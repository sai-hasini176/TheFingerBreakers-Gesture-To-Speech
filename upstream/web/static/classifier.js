/**
 * Client-side landmark feature extraction + distance classifier.
 * Mirrors src/signbridge/features.py and classifier.py for in-browser use.
 */

const WRIST = 0;
const TIPS = [4, 8, 12, 16, 20];
const PIPS = [3, 6, 10, 14, 18];
const MIDDLE_MCP = 9;

function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z || 0) - (b.z || 0);
  return Math.hypot(dx, dy, dz);
}

export function normalizeLandmarks(landmarks) {
  const wrist = landmarks[WRIST];
  const palm = dist(wrist, landmarks[MIDDLE_MCP]) || 1e-6;
  return landmarks.map((lm) => ({
    x: (lm.x - wrist.x) / palm,
    y: (lm.y - wrist.y) / palm,
    z: ((lm.z || 0) - (wrist.z || 0)) / palm,
  }));
}

export function fingerStates(landmarks) {
  const pts = normalizeLandmarks(landmarks);
  const wrist = pts[WRIST];
  return TIPS.map((tipI, i) => {
    const tipD = dist(pts[tipI], wrist);
    const pipD = dist(pts[PIPS[i]], wrist);
    const margin = tipI === 4 ? 0.08 : 0.12;
    return tipD > pipD + margin ? 1 : 0;
  });
}

export function extractFeatures(landmarks) {
  const norm = normalizeLandmarks(landmarks);
  const flat = [];
  for (const p of norm) flat.push(p.x, p.y, p.z);
  const tips = TIPS.map((i) => norm[i]);
  for (let i = 0; i < 5; i++) {
    for (let j = i + 1; j < 5; j++) flat.push(dist(tips[i], tips[j]));
  }
  flat.push(...fingerStates(landmarks));
  return flat;
}

function euclidean(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s);
}

export class DistanceClassifier {
  constructor(bank, { maxDistance = 4.5, wordBoost = 0.92 } = {}) {
    this.maxDistance = maxDistance;
    this.wordBoost = wordBoost;
    this.entries = Object.entries(bank.labels || {}).map(([label, payload]) => ({
      label,
      kind: payload.kind || "letter",
      features: payload.features,
    }));
  }

  predictLandmarks(landmarks) {
    const features = extractFeatures(landmarks);
    if (!this.entries.length) {
      return { label: "?", confidence: 0, kind: "unknown", distance: 999 };
    }

    const scored = this.entries.map((e) => {
      let d = euclidean(features, e.features);
      if (e.kind === "word") d *= this.wordBoost;
      return { d, ...e };
    });
    scored.sort((a, b) => a.d - b.d);
    const best = scored[0];
    const second = scored[1]?.d ?? best.d + 1;

    if (best.d > this.maxDistance) {
      return { label: "?", confidence: 0, kind: "unknown", distance: best.d };
    }

    const states = fingerStates(landmarks);
    const extended = states.reduce((a, b) => a + b, 0);
    if (["A", "E", "S", "M", "N", "T"].includes(best.label) && extended >= 4) {
      return { label: "?", confidence: 0, kind: "unknown", distance: best.d };
    }
    if (best.label === "5" && extended <= 2) {
      return { label: "?", confidence: 0, kind: "unknown", distance: best.d };
    }

    const margin = Math.max(0, second - best.d);
    const confidence = Math.max(
      0,
      Math.min(1, (1 - best.d / this.maxDistance) * 0.7 + margin * 0.25),
    );
    return {
      label: best.label,
      confidence,
      kind: best.kind,
      distance: best.d,
    };
  }
}

export async function loadClassifier(url = "/static/prototypes.json") {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load prototypes");
  const bank = await res.json();
  return new DistanceClassifier(bank);
}
