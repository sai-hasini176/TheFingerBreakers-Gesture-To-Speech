"""Synthetic MediaPipe-style landmark prototypes for ISL alphabet / digits / words.

These are *approximate* hand geometries for MVP demos and unit tests — not a
substitute for a real annotated ISL dataset. Retrain with scripts/train_knn.py
when you have labeled landmark samples.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from .features import extract_features

# Finger curl amounts 0 (extended) → 1 (fully curled)
# Order: thumb, index, middle, ring, pinky
PoseSpec = dict[str, Any]

# Approximate ISL one-handed fingerspelling / digit shapes (static).
# Words use distinctive static poses for the MVP word set.
LETTER_POSES: dict[str, PoseSpec] = {
    # A: fist + thumb beside
    "A": {"curl": [0.2, 0.95, 0.95, 0.95, 0.95], "thumb_side": 0.9},
    "B": {"curl": [0.85, 0.05, 0.05, 0.05, 0.05], "thumb_side": 0.3},
    "C": {"curl": [0.35, 0.45, 0.45, 0.45, 0.4], "spread": 0.7, "arc": 0.6},
    "D": {"curl": [0.5, 0.05, 0.9, 0.9, 0.9], "thumb_side": 0.5},
    "E": {"curl": [0.7, 0.85, 0.85, 0.85, 0.85], "thumb_side": 0.4},
    "F": {"curl": [0.55, 0.7, 0.05, 0.05, 0.05], "ok": True},
    "G": {"curl": [0.15, 0.1, 0.9, 0.9, 0.9], "point_side": True},
    "H": {"curl": [0.4, 0.05, 0.05, 0.9, 0.9], "point_side": True},
    "I": {"curl": [0.6, 0.9, 0.9, 0.9, 0.05], "thumb_side": 0.5},
    "J": {"curl": [0.6, 0.9, 0.9, 0.9, 0.05], "thumb_side": 0.5, "tilt": 0.2},
    "K": {"curl": [0.25, 0.05, 0.15, 0.9, 0.9], "thumb_up": True},
    "L": {"curl": [0.05, 0.05, 0.95, 0.95, 0.95], "thumb_side": 0.1},
    "M": {"curl": [0.85, 0.9, 0.9, 0.9, 0.85], "thumb_under": 3},
    "N": {"curl": [0.85, 0.9, 0.9, 0.85, 0.85], "thumb_under": 2},
    "O": {"curl": [0.55, 0.55, 0.55, 0.55, 0.5], "ok": True, "round": True},
    "P": {"curl": [0.3, 0.1, 0.2, 0.9, 0.9], "point_down": True},
    "Q": {"curl": [0.2, 0.15, 0.9, 0.9, 0.9], "point_down": True},
    "R": {"curl": [0.45, 0.1, 0.15, 0.9, 0.9], "cross": True},
    "S": {"curl": [0.35, 0.95, 0.95, 0.95, 0.95], "thumb_front": True},
    "T": {"curl": [0.4, 0.9, 0.95, 0.95, 0.95], "thumb_between": 1},
    "U": {"curl": [0.55, 0.05, 0.05, 0.95, 0.95], "together": True},
    "V": {"curl": [0.55, 0.05, 0.05, 0.95, 0.95], "spread": 1.2},
    "W": {"curl": [0.6, 0.05, 0.05, 0.05, 0.95], "spread": 1.0},
    "X": {"curl": [0.5, 0.55, 0.95, 0.95, 0.95], "hook": True},
    "Y": {"curl": [0.05, 0.95, 0.95, 0.95, 0.05], "thumb_side": 0.1},
    "Z": {"curl": [0.5, 0.1, 0.9, 0.9, 0.9], "point_side": True, "tilt": -0.15},
}

DIGIT_POSES: dict[str, PoseSpec] = {
    "0": {"curl": [0.55, 0.55, 0.55, 0.55, 0.5], "ok": True, "round": True},
    "1": {"curl": [0.7, 0.05, 0.95, 0.95, 0.95]},
    "2": {"curl": [0.7, 0.05, 0.05, 0.95, 0.95], "spread": 1.1},
    "3": {"curl": [0.15, 0.05, 0.05, 0.05, 0.95], "spread": 0.9},
    "4": {"curl": [0.85, 0.05, 0.05, 0.05, 0.05], "spread": 0.95},
    "5": {"curl": [0.05, 0.05, 0.05, 0.05, 0.05], "spread": 1.15},
    "6": {"curl": [0.5, 0.05, 0.05, 0.05, 0.85], "ok": True},
    "7": {"curl": [0.5, 0.05, 0.05, 0.85, 0.05]},
    "8": {"curl": [0.5, 0.05, 0.85, 0.05, 0.05]},
    "9": {"curl": [0.5, 0.85, 0.05, 0.05, 0.05]},
}

# Static starter-word poses (distinct from single letters for demo stability)
WORD_POSES: dict[str, PoseSpec] = {
    "hello": {"curl": [0.1, 0.08, 0.08, 0.08, 0.08], "spread": 1.25, "wave": True},
    "thank you": {"curl": [0.2, 0.1, 0.1, 0.1, 0.15], "chin": True},
    "yes": {"curl": [0.25, 0.9, 0.9, 0.9, 0.9], "nod": True},
    "no": {"curl": [0.3, 0.1, 0.1, 0.9, 0.9], "spread": 1.0},
    "help": {"curl": [0.2, 0.15, 0.15, 0.15, 0.2], "palm_up": True},
    "please": {"curl": [0.25, 0.12, 0.12, 0.12, 0.18], "circle": True},
}


def _base_open_hand() -> list[list[float]]:
    """Canonical open right hand in normalized image coords (approx)."""
    # Rough anatomical layout (x right, y down) — MediaPipe-like
    return [
        [0.50, 0.85, 0.00],  # wrist
        [0.42, 0.72, 0.02],  # thumb cmc
        [0.36, 0.62, 0.03],  # thumb mcp
        [0.30, 0.52, 0.03],  # thumb ip
        [0.26, 0.42, 0.02],  # thumb tip
        [0.48, 0.62, 0.01],  # index mcp
        [0.48, 0.48, 0.01],
        [0.48, 0.36, 0.01],
        [0.48, 0.24, 0.00],  # index tip
        [0.54, 0.62, 0.00],  # middle mcp
        [0.55, 0.46, 0.00],
        [0.55, 0.32, 0.00],
        [0.55, 0.18, 0.00],  # middle tip
        [0.60, 0.64, -0.01],  # ring mcp
        [0.62, 0.50, -0.01],
        [0.63, 0.38, -0.01],
        [0.64, 0.26, -0.01],  # ring tip
        [0.66, 0.68, -0.02],  # pinky mcp
        [0.68, 0.56, -0.02],
        [0.70, 0.46, -0.02],
        [0.72, 0.36, -0.02],  # pinky tip
    ]


def _lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def synthesize_landmarks(spec: PoseSpec) -> list[list[float]]:
    """Build 21 landmarks from a pose specification."""
    lm = [p[:] for p in _base_open_hand()]
    curls: list[float] = list(spec.get("curl", [0, 0, 0, 0, 0]))
    spread = float(spec.get("spread", 1.0))
    chains = [
        (1, 2, 3, 4),  # thumb
        (5, 6, 7, 8),
        (9, 10, 11, 12),
        (13, 14, 15, 16),
        (17, 18, 19, 20),
    ]
    wrist = lm[0]

    for fi, chain in enumerate(chains):
        curl = curls[fi] if fi < len(curls) else 0.0
        mcp_i = chain[0]
        # Spread fingers sideways from middle axis
        if fi >= 1:
            offset = (fi - 2) * 0.035 * (spread - 1.0)
            for idx in chain:
                lm[idx][0] += offset

        tip_i = chain[-1]
        # Curl tip toward palm (wrist / mcp midpoint)
        palm_target = [
            _lerp(wrist[0], lm[mcp_i][0], 0.55),
            _lerp(wrist[1], lm[mcp_i][1], 0.35) + 0.08,
            wrist[2],
        ]
        for j, idx in enumerate(chain[1:], start=1):
            t = curl * (j / (len(chain) - 1))
            for c in range(3):
                lm[idx][c] = _lerp(lm[idx][c], palm_target[c], t)
            # Keep some articulation
            if curl > 0.5 and j < len(chain) - 1:
                lm[idx][1] = _lerp(lm[idx][1], lm[mcp_i][1] + 0.04 * j, curl * 0.5)

        if spec.get("hook") and fi == 1:
            lm[tip_i][1] += 0.06
            lm[tip_i][0] -= 0.02

    if spec.get("ok") or spec.get("round"):
        # Bring thumb tip near index tip
        lm[4][0] = _lerp(lm[4][0], lm[8][0], 0.7)
        lm[4][1] = _lerp(lm[4][1], lm[8][1], 0.65)

    if spec.get("cross"):
        lm[8][0], lm[12][0] = lm[12][0] + 0.01, lm[8][0] - 0.01

    if spec.get("point_side"):
        for idx in (6, 7, 8):
            lm[idx][0] -= 0.08
            lm[idx][1] += 0.04

    if spec.get("point_down"):
        for idx in (6, 7, 8, 10, 11, 12):
            lm[idx][1] += 0.18

    if spec.get("thumb_front"):
        lm[4][1] = lm[5][1] - 0.02
        lm[4][0] = lm[5][0]

    thumb_under = spec.get("thumb_under")
    if thumb_under:
        target = {1: 6, 2: 10, 3: 14}.get(int(thumb_under), 10)
        lm[4][0] = lm[target][0]
        lm[4][1] = lm[target][1] + 0.03

    if spec.get("thumb_between"):
        lm[4][0] = _lerp(lm[6][0], lm[10][0], 0.5)
        lm[4][1] = lm[6][1] + 0.02

    if "thumb_side" in spec:
        lm[4][0] = _lerp(lm[4][0], 0.22, float(spec["thumb_side"]))

    if spec.get("thumb_up"):
        lm[4][1] = lm[2][1] - 0.18
        lm[4][0] = lm[2][0] - 0.04

    tilt = float(spec.get("tilt", 0.0))
    if tilt:
        cx, cy = lm[0][0], lm[0][1]
        cos_t, sin_t = math.cos(tilt), math.sin(tilt)
        for p in lm:
            x, y = p[0] - cx, p[1] - cy
            p[0] = cx + x * cos_t - y * sin_t
            p[1] = cy + x * sin_t + y * cos_t

    if spec.get("palm_up"):
        for p in lm:
            p[2] -= 0.04

    if spec.get("wave") or spec.get("chin") or spec.get("nod") or spec.get("circle"):
        # Slight global shift so word poses differ from open-5 / letters
        shift = 0.03 if spec.get("wave") else -0.02
        for p in lm:
            p[1] += shift

    return lm


def all_labels() -> list[str]:
    return (
        list(LETTER_POSES.keys())
        + list(DIGIT_POSES.keys())
        + list(WORD_POSES.keys())
    )


def build_prototype_bank() -> dict[str, Any]:
    bank: dict[str, Any] = {"version": "0.1.0", "labels": {}, "meta": {}}
    groups = [
        ("letter", LETTER_POSES),
        ("digit", DIGIT_POSES),
        ("word", WORD_POSES),
    ]
    for kind, poses in groups:
        for label, spec in poses.items():
            landmarks = synthesize_landmarks(spec)
            feats = extract_features(landmarks)
            bank["labels"][label] = {
                "kind": kind,
                "landmarks": landmarks,
                "features": feats,
            }
            bank["meta"][label] = {"kind": kind, "spec_keys": sorted(spec.keys())}
    return bank


def default_bank_path() -> Path:
    return Path(__file__).resolve().parents[2] / "web" / "static" / "prototypes.json"


def save_bank(path: Path | None = None) -> Path:
    path = path or default_bank_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    bank = build_prototype_bank()
    path.write_text(json.dumps(bank), encoding="utf-8")
    return path


def load_bank(path: Path | None = None) -> dict[str, Any]:
    path = path or default_bank_path()
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return build_prototype_bank()
