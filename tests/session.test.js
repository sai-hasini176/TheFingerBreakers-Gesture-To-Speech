import test from 'node:test';
import assert from 'node:assert/strict';
import {Capture, RecognitionSession, VoicePlayer} from '../web/session.js';
import {train, DIM, FRAMES, classify, validateDataset, datasetMode} from '../web/engine.js';
import {handFeatures, legacyFeatures} from '../web/features.js';
const sequence = n => Array.from({length: FRAMES}, () => Array(DIM).fill(n));
const samples = [0,.001,-.001].map(n => ({label: 'Hello Indian', frames: sequence(n)})).concat([1,1.001,.999].map(n => ({label: 'bye bye Indian', frames: sequence(n)})));
function speechHarness() {
 const calls=[]; const synth={cancel(){},resume(){},getVoices:()=>[{voiceURI:'ravi',name:'Ravi',lang:'en-IN'}],speak:u=>calls.push(u)};
 const voice=new VoicePlayer(synth,class{constructor(text){this.text=text}});voice.voiceURI='ravi';
 return {calls,voice};
}
test('regression: fresh variation no longer rejected by tiny near-identical training threshold',()=>{
 const m=train(samples);assert.equal(classify(m,sequence(.03)).accepted,true);
 assert.equal(classify(m,sequence(3)).accepted,false);
});
test('record and inference capture share duration and include a preparation phase',()=>{
 const capture=new Capture(0,'Hello');assert.equal(capture.update(500,null).phase,'prepare');
 for(let t=1200;t<4200;t+=100)capture.update(t,Array(DIM).fill(0));
 const r=capture.update(4200,null);assert.equal(r.valid,true);assert.equal(r.frames.length,30);
});
test('short tracking gaps do not discard accumulated frames',()=>{
 const c=new Capture(0);for(let t=1200;t<4200;t+=100)c.update(t,t%300===0?null:Array(DIM).fill(0));
 assert.equal(c.update(4200,null).valid,true);
});
test('mostly absent or too-short tracking cannot produce a phrase',()=>{
 const c=new Capture(0);for(let t=1200;t<4200;t+=100)c.update(t,t<1600?Array(DIM).fill(0):null);assert.equal(c.update(4200,null).valid,false);
});
test('accepted recognition invokes speech with EXACT trained label and selected voice',()=>{
 const {calls,voice}=speechHarness(); const session=new RecognitionSession({onAccepted:r=>voice.speak(r.label),onFeedback:()=>{}});
 session.recognize(train(samples),sequence(.02),5000);assert.equal(calls.length,1);assert.equal(calls[0].text,'Hello Indian');assert.equal(calls[0].voice.voiceURI,'ravi');
});
test('unknown and ambiguous signs stay silent',()=>{
 const {calls,voice}=speechHarness(), s=new RecognitionSession({onAccepted:r=>voice.speak(r.label),onFeedback:()=>{}});
 s.recognize(train(samples),sequence(3),5000);const ambiguous=samples.map(x=>({...x,frames:sequence(0)}));s.recognize(train(ambiguous),sequence(0),10000);assert.equal(calls.length,0);
});
test('same phrase cannot repeat until hands released; different phrase can speak',()=>{
 const accepted=[],s=new RecognitionSession({onAccepted:r=>accepted.push(r.label),onFeedback:()=>{}}),m=train(samples);
 s.recognize(m,sequence(0),5000);s.recognize(m,sequence(0),10000);assert.equal(accepted.length,1);
 s.observe(11000,false);s.observe(11700,false);s.recognize(m,sequence(0),15000);assert.equal(accepted.length,2);
 s.recognize(m,sequence(1),20000);assert.equal(accepted.at(-1),'bye bye Indian');
});
test('mute suppresses speech and unmute restores it',()=>{const {calls,voice}=speechHarness();voice.muted=true;assert.equal(voice.speak('Hello'),false);assert.equal(calls.length,0);voice.muted=false;voice.speak('Hello');assert.equal(calls.length,1)});
test('voice errors report actual failure',()=>{const feedback=[],v=new VoicePlayer({cancel(){},getVoices:()=>[],speak:u=>u.onerror({error:'not-allowed'})},class{},s=>feedback.push(s));v.speak('hello');assert.match(feedback[0],/not-allowed/)});
test('old exports retain their required legacy feature format',()=>{const data={version:1,samples};validateDataset(data);assert.equal(datasetMode(data),'legacy141');assert.equal(datasetMode({version:2,featureMode:'hands-v2',samples}),'hands-v2')});
test('new features do not require shoulders and are scale/translation tolerant',()=>{
 function hand(dx=0,scale=1){return Array.from({length:21},(_,j)=>({x:.3+dx+(j%5)*.02*scale,y:.3+Math.floor(j/5)*.03*scale,z:0}))}
 const a=handFeatures({landmarks:[hand()],handedness:[[{categoryName:'Left'}]]});const b=handFeatures({landmarks:[hand(.1,1.2)],handedness:[[{categoryName:'Left'}]]});
 assert.equal(a.length,141);for(let i=0;i<126;i++)assert.ok(Math.abs(a[i]-b[i])<1e-10);assert.equal(handFeatures({landmarks:[]}),null);
});
test('legacy extraction rejects missing pose with an explicit null',()=>assert.equal(legacyFeatures({landmarks:[[]]},{}),null));
test('prototype-like phrase labels cannot poison thresholds',()=>{const data=samples.map(s=>({...s,label:s.label==='Hello Indian'?'__proto__':'constructor'}));const m=train(data);assert.equal(typeof m.limits.__proto__,'number');assert.equal(classify(m,sequence(0)).label,'__proto__')});
