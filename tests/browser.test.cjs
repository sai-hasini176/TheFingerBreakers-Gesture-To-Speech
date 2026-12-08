/* Engineering integration test: mocked webcam landmarks + speech engine. Not real ISL validation. */
const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,headless:true,args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{
 window.__spoken=[];window.__gesture=0;window.__showHand=true;
 const fakeVoice={voiceURI:'ravi',name:'Microsoft Ravi',lang:'en-IN',localService:true};
 Object.defineProperty(window,'speechSynthesis',{value:{cancel(){},resume(){},getVoices:()=>[fakeVoice],addEventListener(){},speak(u){window.__spoken.push({text:u.text,voice:u.voice?.voiceURI});u.onstart?.();u.onend?.()}}});
 window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
 navigator.mediaDevices.getUserMedia=async()=>new MediaStream();
 Object.defineProperty(HTMLMediaElement.prototype,'readyState',{get(){return 4}});
 Object.defineProperty(HTMLMediaElement.prototype,'currentTime',{get(){return performance.now()/1000}});
 HTMLMediaElement.prototype.play=async()=>{};
});
await page.route('**/static/vendor/vision_bundle.mjs',route=>route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:`
export const FilesetResolver={forVisionTasks:async()=>({})};
export class HandLandmarker{static async createFromOptions(){return new HandLandmarker()}close(){}detectForVideo(){
 if(!window.__showHand)return{landmarks:[],handedness:[]};
 const g=window.__gesture;const lm=Array.from({length:21},(_,j)=>({x:.3+(j%5)*.025,y:.3+Math.floor(j/5)*.035,z:0}));
 for(const i of [4,8,12,16,20]){lm[i].y+=g*.14;lm[i].x+=g*.02;}
 return {landmarks:[lm],handedness:[[{categoryName:'Left'}]]};}}
export class PoseLandmarker{static async createFromOptions(){return new PoseLandmarker()}close(){}detectForVideo(){return {landmarks:[Array.from({length:33},(_,i)=>({x:.3+(i%2)*.3,y:.4,z:0,visibility:1}))]}}}
`}));
await page.goto(process.env.APP_URL||'http://127.0.0.1:8765');await page.clock.install();
assert.match(await page.title(),/The Finger Breakers/);
await page.locator('#test-voice').click();assert.match((await page.evaluate(()=>window.__spoken))[0].text,/Finger Breakers/);
await page.locator('#record').click();await page.clock.runFor(4500);
assert.match(await page.locator('#phrase-list').textContent(),/1 example/);
for(let i=0;i<2;i++){await page.locator('#record').click();await page.clock.runFor(4500)}
await page.locator('#phrase').fill('Bye bye');await page.evaluate(()=>{window.__gesture=1});
for(let i=0;i<3;i++){await page.locator('#record').click();await page.clock.runFor(4500)}
assert.match(await page.locator('#phrase-list').textContent(),/Bye bye/);
await page.locator('#build').click();assert.equal(await page.locator('#live-panel').isVisible(),true);
await page.locator('#voice').selectOption('ravi');await page.evaluate(()=>{window.__gesture=0});
await page.locator('#once').click();await page.clock.runFor(4500);
assert.equal(await page.locator('#result').textContent(),'Hello');
let spoken=await page.evaluate(()=>window.__spoken);assert.equal(spoken.at(-1).text,'Hello');assert.equal(spoken.at(-1).voice,'ravi');
// No need for the stillness gate; same controlled input used through record and inference paths.
await page.locator('#once').click();await page.clock.runFor(4500);
assert.match(await page.locator('#recognition-status').textContent(),/Same phrase already/);
assert.equal((await page.evaluate(()=>window.__spoken)).length,spoken.length);
await page.evaluate(()=>{window.__gesture=1});await page.locator('#once').click();await page.clock.runFor(4500);
assert.equal((await page.evaluate(()=>window.__spoken)).at(-1).text,'Bye bye');
// Unknown/no-hand input cannot trigger speech.
const count=(await page.evaluate(()=>window.__spoken)).length;await page.evaluate(()=>{window.__showHand=false});
await page.locator('#once').click();await page.clock.runFor(4500);assert.equal((await page.evaluate(()=>window.__spoken)).length,count);
assert.match(await page.locator('#status').textContent(),/tracked/);
await page.locator('#captions').uncheck();assert.equal(await page.locator('#result').isVisible(),false);await page.locator('#captions').check();
await page.locator('#remember').check();assert.ok(await page.evaluate(()=>localStorage.getItem('finger-breakers-examples-v2')));
await page.locator('#stop-camera').click();assert.equal(await page.locator('#camera-badge').textContent(),'Camera off');
await page.evaluate(()=>window.scrollTo(0,0));
await page.screenshot({path:process.env.SCREENSHOT||'/tmp/finger-breakers-desktop.png',fullPage:true});
await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
await page.screenshot({path:'/tmp/finger-breakers-mobile.png',fullPage:true});
// Legacy SignBridge exports also pass through real UI import -> recognition -> speech.
await page.setViewportSize({width:1440,height:1000});
const legacy=await page.evaluate(async()=>{
 const {legacyFeatures}=await import('/static/features.js');
 const pose={landmarks:[Array.from({length:33},(_,i)=>({x:.3+(i%2)*.3,y:.4,z:0,visibility:1}))]};
 const out=[];for(const g of [0,1]){
  const lm=Array.from({length:21},(_,j)=>({x:.3+(j%5)*.025,y:.3+Math.floor(j/5)*.035,z:0}));
  for(const i of [4,8,12,16,20]){lm[i].y+=g*.14;lm[i].x+=g*.02;}
  const f=legacyFeatures({landmarks:[lm],handedness:[[{categoryName:'Left'}]]},pose);
  for(let n=0;n<3;n++)out.push({label:g?'Legacy bye':'Legacy hello',frames:Array.from({length:24},()=>f.slice())});
 }return {version:1,samples:out};
});
page.once('dialog',d=>d.accept());
await page.locator('#import').setInputFiles({name:'signbridge-examples.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
await page.waitForFunction(()=>document.querySelector('#format-note').textContent.includes('Imported SignBridge'));
await page.evaluate(()=>{window.__showHand=true;window.__gesture=0});
await page.locator('#once').click();await page.clock.runFor(4500);
assert.equal((await page.evaluate(()=>window.__spoken)).at(-1).text,'Legacy hello');
assert.deepEqual(errors,[]);await browser.close();console.log('PASS: UI recording x6 → build → accepted recognition → exact selected-voice speech; repeated/unknown suppression; captions; storage; camera stop; mobile layout. Mock inputs only.');
})().catch(e=>{console.error(e);process.exit(1)});
