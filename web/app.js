import {resample, train, validateDataset, datasetMode, DEFAULT_MODE, MAX_SAMPLES} from './engine.js';
import {handFeatures, legacyFeatures} from './features.js';
import {Capture, RecognitionSession, VoicePlayer} from './session.js';
const $ = id => document.getElementById(id);
const STORE = 'finger-breakers-examples-v2';
let samples = [], model = null, featureMode = DEFAULT_MODE, tab = 'train';
let stream = null, hands = null, pose = null, epoch = 0, busy = false, raf = 0, lastVideo = -1, lastInfer = 0;
let capture = null, captureType = '', live = false, nextRound = 0, lastPhrase = '', saving = false;
const status = text => { $('status').textContent = text; };
const voice = new VoicePlayer(window.speechSynthesis, window.SpeechSynthesisUtterance, text => { $('speech-status').textContent = text; });
const session = new RecognitionSession({
  onAccepted: r => {
    lastPhrase = r.label; $('result').textContent = r.label;
    $('recognition-status').textContent = `Recognised: ${r.label}. Lower your hands briefly before repeating it.`;
    banner('Recognised · ' + r.label); voice.speak(r.label); diagnostics(r);
  },
  onFeedback: r => {
    const messages = {
      'too-different': 'No match this round. Use the same hand, gesture and timing as your recordings. Try Flexible tolerance if needed.',
      'ambiguous': 'Two phrases look too similar. No speech this round. Record more distinct examples.',
      'repeat-blocked': 'Same phrase already spoken. Lower your hands out of view for a moment, or click Allow same phrase again.'
    };
    $('recognition-status').textContent = messages[r.reason]; banner(r.reason === 'repeat-blocked' ? 'Lower hands to repeat' : 'No accepted match'); diagnostics(r);
  }
});
function diagnostics(r) {
  $('diagnostics').textContent = `Closest: ${r.label} · distance ${r.distance.toFixed(3)} · tolerance ${r.limit.toFixed(3)} · next phrase ${r.second.toFixed(3)} · ${r.reason}. Lower distance is a closer match, not a probability.`;
}
function banner(text, signing = false) { $('capture-banner').textContent = text; $('capture-banner').classList.toggle('signing', signing); }
function setTab(value) {
  if (capture) { capture = null; status('Current signing round cancelled. Saved examples are unchanged.'); }
  pauseLive(false); tab = value;
  $('teach-panel').hidden = value !== 'train'; $('live-panel').hidden = value !== 'live';
  $('tab-train').setAttribute('aria-pressed', String(value === 'train')); $('tab-live').setAttribute('aria-pressed', String(value === 'live'));
  banner(value === 'live' ? 'Press Start signing' : 'Ready to record'); render();
}
function dataset() { return {version: 2, featureMode, samples}; }
function persist() {
  if (!saving) return;
  try { localStorage.setItem(STORE, JSON.stringify(dataset())); $('storage-status').textContent = 'Examples saved on this browser/device. Delete all removes this saved copy.'; }
  catch { saving = false; $('remember').checked = false; $('storage-status').textContent = 'Device saving failed. Export your examples now to keep them.'; }
}
function render() {
  const counts = new Map(); for (const s of samples) counts.set(s.label, (counts.get(s.label) || 0) + 1);
  $('phrase-list').replaceChildren();
  if (!counts.size) { const p = document.createElement('p'); p.className = 'small'; p.textContent = 'No examples yet. Record your first phrase.'; $('phrase-list').append(p); }
  for (const [label, count] of counts) {
    const row = document.createElement('div'); row.className = 'phrase-row';
    const text = document.createElement('div'), strong = document.createElement('strong'), small = document.createElement('small');
    strong.textContent = label; small.textContent = `${count} example${count === 1 ? '' : 's'} · ${count >= 3 ? 'ready to build' : 3 - count + ' more needed'}`; text.append(strong, small);
    const del = document.createElement('button'); del.className = 'ghost'; del.textContent = 'Remove'; del.setAttribute('aria-label', 'Remove phrase ' + label); del.disabled = Boolean(capture);
    del.onclick = () => { if (!confirm(`Remove all examples of “${label}”?`)) return; pauseLive(); samples = samples.filter(s => s.label !== label); model = null; persist(); render(); };
    row.append(text, del); $('phrase-list').append(row);
  }
  $('model-badge').textContent = model ? `${model.labels.length} phrases · ready` : `${samples.length} examples · not built`;
  $('model-message').textContent = model ? (model.warnings.join(' ') || 'Model built. Test with a new signing attempt in Sign & speak.') : 'Record 3 examples for each of 2 different phrases, then build.';
  $('format-note').textContent = featureMode === 'legacy141' ? 'Imported SignBridge format: keep shoulders and hands visible. New takes here use that same format.' : 'Hand-only tracking · one or two hands · keep the same signing hand as training.';
  $('record').disabled = Boolean(capture) || busy || samples.length >= MAX_SAMPLES;
  $('build').disabled = Boolean(capture) || !samples.length;
  $('import').disabled = Boolean(capture); $('clear').disabled = Boolean(capture); $('export').disabled = !samples.length;
}
function updateVoices() {
  const list = window.speechSynthesis?.getVoices() || [], previous = voice.voiceURI;
  $('voice').replaceChildren();
  const def = document.createElement('option'); def.value = ''; def.textContent = 'System default voice'; $('voice').append(def);
  for (const v of list) { const o = document.createElement('option'); o.value = v.voiceURI; o.textContent = `${v.name} · ${v.lang}${v.localService ? ' · local' : ' · may use network'}`; $('voice').append(o); }
  voice.voiceURI = list.some(v => v.voiceURI === previous) ? previous : (list.find(v => v.localService && v.lang.startsWith('en'))?.voiceURI || '');
  $('voice').value = voice.voiceURI;
}
function pauseLive(clearSpeech = true) {
  live = false; capture = null; nextRound = 0; $('live').textContent = 'Start signing'; $('progress').value = 0;
  if (clearSpeech) voice.stop(); render();
}
function stopCamera(message = 'Camera stopped. Your saved examples remain available.') {
  epoch++; pauseLive(); cancelAnimationFrame(raf); raf = 0;
  stream?.getTracks().forEach(t => t.stop()); stream = null; $('video').srcObject = null;
  hands?.close(); pose?.close(); hands = pose = null; busy = false; lastVideo = -1;
  $('start-camera').disabled = false; $('start-camera').textContent = 'Start camera'; $('camera-badge').textContent = 'Camera off'; $('tracking').textContent = 'No tracking'; $('camera-empty').hidden = false;
  $('overlay').getContext('2d').clearRect(0, 0, $('overlay').width, $('overlay').height);
  banner('Camera off'); status(message); render();
}
async function startCamera() {
  if (stream) return true; if (busy) return false;
  const token = ++epoch; busy = true; $('start-camera').disabled = true; $('start-camera').textContent = 'Starting…'; render(); status('Loading bundled camera models…');
  try {
    const vision = await import('/static/vendor/vision_bundle.mjs'); if (token !== epoch) return false;
    const fs = await vision.FilesetResolver.forVisionTasks('/static/vendor/wasm');
    const h = await vision.HandLandmarker.createFromOptions(fs, {
      baseOptions: {modelAssetPath: '/static/vendor/hand_landmarker.task', delegate: 'CPU'}, runningMode: 'VIDEO', numHands: 2,
      minHandDetectionConfidence: .4, minHandPresenceConfidence: .4, minTrackingConfidence: .4
    }); if (token !== epoch) { h.close(); return false; } hands = h;
    if (featureMode === 'legacy141') {
      const p = await vision.PoseLandmarker.createFromOptions(fs, {baseOptions: {modelAssetPath: '/static/vendor/pose_landmarker_lite.task', delegate: 'CPU'}, runningMode: 'VIDEO', numPoses: 1});
      if (token !== epoch) { p.close(); return false; } pose = p;
    }
    const s = await navigator.mediaDevices.getUserMedia({video: {width: {ideal: 640}, height: {ideal: 480}}, audio: false});
    if (token !== epoch) { s.getTracks().forEach(t => t.stop()); return false; }
    stream = s; $('video').srcObject = s; await $('video').play(); if (token !== epoch) return false;
    busy = false; $('camera-empty').hidden = true; $('camera-badge').textContent = 'Camera live'; $('start-camera').textContent = 'Camera on';
    status('Camera ready. Keep your hands clearly visible.'); render(); lastVideo = -1; lastInfer = 0; loop(); return true;
  } catch (e) {
    if (token !== epoch) return false;
    stopCamera(e.name === 'NotAllowedError' ? 'Camera permission denied. Allow camera in your browser’s site settings.' : 'Camera/model error: ' + e.message); return false;
  }
}
function draw(result) {
  const c = $('overlay'); if (c.width !== 640) { c.width = 640; c.height = 480; }
  const ctx = c.getContext('2d'); ctx.clearRect(0, 0, c.width, c.height); ctx.fillStyle = '#d8f56a';
  for (const hand of result.landmarks || []) for (const p of hand) { ctx.beginPath(); ctx.arc(p.x * c.width, p.y * c.height, 3, 0, Math.PI * 2); ctx.fill(); }
}
function finishRound(r, now) {
  const completed = capture, kind = captureType; capture = null; $('progress').value = 1;
  if (!r.valid) { banner('Tracking incomplete · try again'); status(`Only ${Math.round(r.coverage * 100)}% of sampled frames tracked. Keep hands visible${featureMode === 'legacy141' ? ' and shoulders in view' : ''}.`); }
  else if (kind === 'record') {
    samples.push({label: completed.label, frames: resample(r.frames)}); model = null; persist(); render(); banner('Example saved ✓'); status(`Saved an example of “${completed.label}”. Record again or add your next phrase.`);
  } else {
    const result = session.recognize(model, r.frames, now, Number($('sensitivity').value));
    status(result.accepted ? 'Accepted phrase sent to your selected voice.' : $('recognition-status').textContent);
  }
  if (live) nextRound = now + 1800;
  else if (kind === 'once') $('live').textContent = 'Start signing';
  render();
}
function processCapture(now, f, isNewFrame) {
  if (!capture) return;
  const elapsed = now - capture.start;
  if (!isNewFrame && elapsed < capture.prepareMs + capture.durationMs) return;
  const r = capture.update(now, f);
  if (r.phase === 'done') { finishRound(r, now); return; }
  $('progress').value = r.progress;
  if (r.phase === 'prepare') banner('GET READY · ' + Math.ceil(r.remaining / 1000));
  else banner('SIGN NOW · ' + (r.remaining / 1000).toFixed(1) + 's', true);
}
function loop() {
  if (!stream || !hands) return;
  try {
    const v = $('video'), now = performance.now(); let f = null, fresh = false;
    if (v.readyState >= 2 && v.currentTime !== lastVideo && now - lastInfer >= 66) {
      lastVideo = v.currentTime; lastInfer = now; fresh = true;
      const h = hands.detectForVideo(v, now); draw(h);
      f = featureMode === 'legacy141' ? legacyFeatures(h, pose.detectForVideo(v, now)) : handFeatures(h);
      $('tracking').textContent = f ? `${h.landmarks.length} hand${h.landmarks.length > 1 ? 's' : ''} tracked` : h.landmarks?.length ? 'Body/hand tracking incomplete' : 'Show your hands';
      session.observe(now, Boolean(h.landmarks?.length));
    }
    if (live && !capture && nextRound && now >= nextRound) { capture = new Capture(now); captureType = 'live'; nextRound = 0; render(); }
    processCapture(now, f, fresh);
    raf = requestAnimationFrame(loop);
  } catch (e) { stopCamera('Tracking stopped: ' + e.message); }
}
async function beginRecord() {
  if (capture || busy) return;
  const label = $('phrase').value.trim();
  if (!label || label.length > 80 || /[\x00-\x1f\x7f]/.test(label)) { status('Enter a phrase of 1–80 characters.'); return; }
  if (samples.length >= MAX_SAMPLES) { status('150-example limit reached. Export before removing examples.'); return; }
  pauseLive(); if (!await startCamera()) return;
  capture = new Capture(performance.now(), label); captureType = 'record'; banner('GET READY · 2'); status('Wait for SIGN NOW, then perform your gesture.'); render();
}
async function beginSigning(continuous) {
  if (capture) { status('Finish or pause this round first.'); return; }
  if (!model) { status('Build your phrase model in Teach phrases first.'); return; }
  if (!await startCamera()) return;
  live = continuous; captureType = continuous ? 'live' : 'once'; capture = new Capture(performance.now()); nextRound = 0;
  $('live').textContent = continuous ? 'Pause signing' : 'Start signing'; status('Wait for SIGN NOW. The accepted phrase will speak automatically.'); banner('GET READY · 2'); render();
}
$('tab-train').onclick = () => setTab('train'); $('tab-live').onclick = () => setTab('live');
$('start-camera').onclick = startCamera; $('stop-camera').onclick = () => stopCamera(); $('record').onclick = beginRecord;
$('build').onclick = () => { try { model = train(samples); session.reset(); setTab('live'); $('recognition-status').textContent = model.warnings.join(' ') || 'Model ready. Press Start signing, then watch the camera countdown.'; status('Model built. Start signing beside your camera preview.'); } catch (e) { status(e.message); } render(); };
$('live').onclick = () => { if (live) { pauseLive(); banner('Signing paused'); status('Signing paused. Camera stays on.'); } else beginSigning(true); };
$('once').onclick = () => beginSigning(false); $('rearm').onclick = () => { session.rearmed = true; status('Same phrase allowed on the next accepted round.'); };
$('voice').onchange = () => { voice.voiceURI = $('voice').value; };
$('test-voice').onclick = () => voice.speak('The Finger Breakers voice is working.');
$('repeat').onclick = () => lastPhrase ? voice.speak(lastPhrase) : status('No accepted phrase yet. Use Test voice to check audio.');
$('mute').onclick = () => { voice.muted = !voice.muted; if (voice.muted) voice.stop(); $('mute').textContent = voice.muted ? 'Unmute speech' : 'Mute speech'; $('mute').setAttribute('aria-pressed', String(voice.muted)); $('speech-status').textContent = voice.muted ? 'Muted. Accepted phrases still appear as captions.' : 'Speech enabled.'; };
$('captions').onchange = () => { $('result').hidden = !$('captions').checked; };
$('export').onclick = () => {
  const blob = new Blob([JSON.stringify(dataset())], {type: 'application/json'}), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = 'the-finger-breakers-examples.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); status('Examples exported. Keep that JSON to restore your model.');
};
$('import').onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    if (file.size > 4000000) throw Error('File exceeds the 4 MB limit.');
    const data = JSON.parse(await file.text()), incoming = validateDataset(data);
    if (samples.length && !confirm('Replace your current examples? Export them first if needed.')) return;
    stopCamera(); samples = incoming; featureMode = datasetMode(data); model = null; session.reset(); persist(); render();
    try { model = train(samples); setTab('live'); status('Examples imported and model rebuilt. Press Start signing.'); $('recognition-status').textContent = model.warnings.join(' ') || 'Imported model ready.'; }
    catch (e) { setTab('train'); status('Examples imported. ' + e.message); }
    render();
  } catch (e) { status('Import rejected: ' + e.message); } finally { e.target.value = ''; }
};
$('remember').onchange = () => {
  saving = $('remember').checked;
  if (saving) persist(); else { try { localStorage.removeItem(STORE); } catch {} $('storage-status').textContent = 'Saved device copy removed. Current tab examples are still available.'; }
};
$('clear').onclick = () => {
  if (!confirm('Delete all examples and the saved device copy? Export first if needed.')) return;
  stopCamera(); samples = []; model = null; featureMode = DEFAULT_MODE; lastPhrase = ''; session.reset(); saving = false; $('remember').checked = false;
  try { localStorage.removeItem(STORE); } catch {} $('storage-status').textContent = 'Examples deleted.'; $('result').textContent = 'Your next phrase starts with you.'; setTab('train'); status('Cleared. Record new phrases to begin.');
};
window.addEventListener('pagehide', () => stopCamera());
document.addEventListener('visibilitychange', () => { if (document.hidden && (stream || busy)) stopCamera('Camera stopped because this tab was hidden. Your examples are retained.'); });
window.addEventListener('beforeunload', e => { if (samples.length && !saving) { e.preventDefault(); e.returnValue = ''; } });
window.speechSynthesis?.addEventListener('voiceschanged', updateVoices); updateVoices();
try {
  const saved = localStorage.getItem(STORE);
  if (saved && saved.length <= 4000000) {
    const data = JSON.parse(saved); samples = validateDataset(data); featureMode = datasetMode(data); saving = true; $('remember').checked = true;
    try { model = train(samples); } catch {} $('storage-status').textContent = 'Restored your opt-in device-saved examples.'; status('Saved examples restored. Build model if needed, then Start signing.');
  }
} catch { $('storage-status').textContent = 'Saved data could not be restored. Import a valid export instead.'; }
render();
