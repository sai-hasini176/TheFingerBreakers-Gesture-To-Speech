import {classify} from './engine.js';
/** Timer-driven capture shared by training and inference. No stillness gate. */
export class Capture {
  constructor(now, label = '', prepareMs = 1200, durationMs = 3000) {
    this.start = now; this.label = label; this.prepareMs = prepareMs; this.durationMs = durationMs; this.frames = []; this.total = 0; this.first = null; this.last = null;
  }
  update(now, frame) {
    const elapsed = now - this.start;
    if (elapsed < this.prepareMs) return {phase: 'prepare', remaining: this.prepareMs - elapsed, progress: 0};
    if (elapsed < this.prepareMs + this.durationMs) {
      this.total++;
      if (frame) { this.frames.push(frame); if (this.first === null) this.first = now; this.last = now; }
      return {phase: 'capture', remaining: this.prepareMs + this.durationMs - elapsed, progress: (elapsed - this.prepareMs) / this.durationMs};
    }
    return {phase: 'done', valid: this.frames.length >= 8 && this.frames.length / Math.max(1, this.total) >= .4 && this.last - this.first >= 1000, frames: this.frames, coverage: this.frames.length / Math.max(1, this.total)};
  }
}
export class RecognitionSession {
  constructor({onAccepted, onFeedback}) { this.onAccepted = onAccepted; this.onFeedback = onFeedback; this.reset(); }
  reset() { this.lastLabel = ''; this.lastAt = -Infinity; this.releasedAt = null; this.rearmed = true; }
  observe(now, hasHands) {
    if (hasHands) this.releasedAt = null;
    else { if (this.releasedAt === null) this.releasedAt = now; if (now - this.releasedAt >= 600) this.rearmed = true; }
  }
  recognize(model, frames, now, sensitivity = 1) {
    const r = classify(model, frames, sensitivity);
    if (!r.accepted) { this.onFeedback(r); return r; }
    if (now - this.lastAt < 1000 || (r.label === this.lastLabel && !this.rearmed)) {
      const suppressed = {...r, accepted: false, reason: 'repeat-blocked'}; this.onFeedback(suppressed); return suppressed;
    }
    this.lastLabel = r.label; this.lastAt = now; this.rearmed = false;
    this.onAccepted(r); return r;
  }
}
/** Explicitly injectable so tests can prove accepted recognition calls the selected voice. */
export class VoicePlayer {
  constructor(synth, Utterance, onStatus = () => {}) { this.synth = synth; this.Utterance = Utterance; this.onStatus = onStatus; this.muted = false; this.voiceURI = ''; this.rate = .95; }
  stop() { this.synth?.cancel(); }
  speak(text) {
    if (this.muted) { this.onStatus('Speech is muted.'); return false; }
    if (!this.synth || !this.Utterance) { this.onStatus('Speech is not supported in this browser.'); return false; }
    this.stop(); this.synth.resume?.();
    const u = new this.Utterance(text), selected = this.synth.getVoices().find(v => v.voiceURI === this.voiceURI);
    if (selected) { u.voice = selected; u.lang = selected.lang; } else u.lang = 'en-IN';
    u.rate = this.rate;
    u.onstart = () => this.onStatus('Speaking…');
    u.onend = () => this.onStatus('Speech finished.');
    u.onerror = e => this.onStatus(`Voice error: ${e.error}. Click Test voice and check the tab is unmuted.`);
    this.current = u; this.synth.speak(u); return true;
  }
}
