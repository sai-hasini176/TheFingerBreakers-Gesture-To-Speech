const valid = f => f.length === 141 && f.every(v => Number.isFinite(v) && Math.abs(v) <= 20);
/** New recordings need only hands, not continuously visible shoulders. */
export function handFeatures(result) {
  if (!result.landmarks?.length) return null;
  const f = Array(141).fill(0), wrists = [];
  for (let i = 0; i < result.landmarks.length; i++) {
    const lm = result.landmarks[i]; if (lm.length !== 21) return null;
    const wrist = lm[0], slot = result.handedness?.[i]?.[0]?.categoryName === 'Left' ? 0 : 1;
    const palm = Math.hypot(lm[9].x - wrist.x, lm[9].y - wrist.y, (lm[9].z || 0) - (wrist.z || 0));
    if (palm < .008) return null;
    lm.forEach((v, j) => { f[slot * 63 + j * 3] = (v.x - wrist.x) / palm; f[slot * 63 + j * 3 + 1] = (v.y - wrist.y) / palm; f[slot * 63 + j * 3 + 2] = ((v.z || 0) - (wrist.z || 0)) / palm; });
    f[126 + slot] = 1;
    // Image-space wrist positions keep trajectory information; moderate weight reduces framing sensitivity.
    f[128 + slot * 3] = wrist.x * .8; f[129 + slot * 3] = wrist.y * .8; f[130 + slot * 3] = palm;
    wrists[slot] = wrist;
  }
  if (wrists[0] && wrists[1]) { f[134] = (wrists[0].x - wrists[1].x) * 2; f[135] = (wrists[0].y - wrists[1].y) * 2; }
  return valid(f) ? f : null;
}
/** Compatibility with version-one exports. These still require shoulder/pose tracking. */
export function legacyFeatures(h, p) {
  const body = p?.landmarks?.[0];
  if (!body || !h.landmarks?.length || body[11].visibility < .5 || body[12].visibility < .5) return null;
  const cx = (body[11].x + body[12].x) / 2, cy = (body[11].y + body[12].y) / 2;
  const scale = Math.hypot(body[11].x - body[12].x, body[11].y - body[12].y); if (scale < .05) return null;
  const f = Array(126).fill(0);
  for (let i = 0; i < h.landmarks.length; i++) {
    const slot = h.handedness[i]?.[0]?.categoryName === 'Left' ? 0 : 1;
    h.landmarks[i].forEach((v, j) => { f[slot * 63 + j * 3] = (v.x - cx) / scale; f[slot * 63 + j * 3 + 1] = (v.y - cy) / scale; f[slot * 63 + j * 3 + 2] = v.z / scale; });
  }
  for (const i of [0, 11, 12, 13, 14]) f.push((body[i].x - cx) / scale, (body[i].y - cy) / scale, body[i].z / scale);
  return valid(f) ? f : null;
}
