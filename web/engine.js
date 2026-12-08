/** Personal temporal-template recognizer. Scores are distances, not probabilities. */
export const FRAMES = 24, DIM = 141, MAX_SAMPLES = 150;
export const DEFAULT_MODE = 'hands-v2';
export function distance(a, b) {
  let sum = 0;
  for (let k = 0; k < DIM; k++) sum += (a[k] - b[k]) ** 2;
  return Math.sqrt(sum / DIM);
}
export function resample(frames) {
  if (!Array.isArray(frames) || frames.length < 8) throw Error('Not enough tracked frames. Keep your hands visible.');
  return Array.from({length: FRAMES}, (_, i) => {
    const pos = i * (frames.length - 1) / (FRAMES - 1), lo = Math.floor(pos), hi = Math.ceil(pos), alpha = pos - lo;
    return frames[lo].map((v, k) => v * (1 - alpha) + frames[hi][k] * alpha);
  });
}
export function dtw(a, b) {
  let costs = Array(b.length + 1).fill(Infinity), lens = Array(b.length + 1).fill(0);
  costs[0] = 0;
  for (let i = 1; i <= a.length; i++) {
    const next = Array(b.length + 1).fill(Infinity), nl = Array(b.length + 1).fill(0);
    for (let j = Math.max(1, i - 6); j <= Math.min(b.length, i + 6); j++) {
      const opts = [[costs[j - 1], lens[j - 1]], [costs[j], lens[j]], [next[j - 1], nl[j - 1]]];
      const best = opts.reduce((p, q) => q[0] < p[0] ? q : p);
      next[j] = best[0] + distance(a[i - 1], b[j - 1]); nl[j] = best[1] + 1;
    }
    costs = next; lens = nl;
  }
  return costs[b.length] / Math.max(1, lens[b.length]);
}
export function validateDataset(data) {
  if (!data || ![1, 2].includes(data.version) || !Array.isArray(data.samples) || data.samples.length > MAX_SAMPLES) throw Error('Invalid dataset version or sample count.');
  if (data.version === 2 && !['hands-v2', 'legacy141'].includes(data.featureMode)) throw Error('Unsupported feature format.');
  for (const s of data.samples) {
    if (typeof s.label !== 'string' || !s.label.trim() || s.label.length > 80 || /[\x00-\x1f\x7f]/.test(s.label) || !Array.isArray(s.frames) || s.frames.length !== FRAMES) throw Error('Invalid phrase or sequence.');
    for (const f of s.frames) if (!Array.isArray(f) || f.length !== DIM || f.some(v => typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 20)) throw Error('Invalid coordinate data.');
  }
  return data.samples;
}
export function datasetMode(data) { return data.version === 1 ? 'legacy141' : data.featureMode; }
export function train(samples) {
  validateDataset({version: 1, samples});
  const groups = new Map();
  for (const s of samples) { if (!groups.has(s.label)) groups.set(s.label, []); groups.get(s.label).push(s.frames); }
  if (groups.size < 2) throw Error('Record 2 different phrases, with at least 3 examples each.');
  const limits = Object.create(null), warnings = [];
  for (const [label, seqs] of groups) {
    if (seqs.length < 3) throw Error(`Record at least 3 examples of “${label}”.`);
    const own = seqs.map((a, i) => Math.min(...seqs.filter((_, j) => i !== j).map(b => dtw(a, b))));
    const cross = Math.min(...seqs.map(a => Math.min(...samples.filter(s => s.label !== label).map(s => dtw(a, s.frames)))));
    // Avoid the previous near-zero threshold for almost identical training takes.
    // Bound tolerance by separation from competing classes and an absolute ceiling.
    limits[label] = Math.min(.38, Math.max(.075, Math.max(...own) * 1.8), cross * .72);
    if (cross < .04 || Math.max(...own) > cross * .7) warnings.push(`“${label}” overlaps another phrase or has inconsistent examples. Use distinct gestures / record more consistent takes.`);
  }
  return {samples: structuredClone(samples), limits, warnings, labels: [...groups.keys()]};
}
export function classify(model, frames, sensitivity = 1) {
  const q = resample(frames), scores = new Map();
  for (const s of model.samples) scores.set(s.label, Math.min(scores.get(s.label) ?? Infinity, dtw(q, s.frames)));
  const ranked = [...scores].sort((a, b) => a[1] - b[1]);
  const [label, d] = ranked[0], second = ranked[1]?.[1] ?? Infinity;
  const limit = model.limits[label] * Math.max(.7, Math.min(1.3, sensitivity));
  const ambiguous = second - d <= Math.max(.004, d * .12);
  return {accepted: d <= limit && !ambiguous, label, distance: d, limit, second, reason: ambiguous ? 'ambiguous' : d > limit ? 'too-different' : 'matched'};
}
export function predict(model, frames) { const result = classify(model, frames); return result.accepted ? result : null; }
