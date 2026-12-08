"""Landmark feature extraction for MediaPipe Hands (21 points)."""

from __future__ import annotations

from typing import Sequence

# MediaPipe Hand landmark indices
WRIST = 0
THUMB_CMC, THUMB_MCP, THUMB_IP, THUMB_TIP = 1, 2, 3, 4
INDEX_MCP, INDEX_PIP, INDEX_DIP, INDEX_TIP = 5, 6, 7, 8
MIDDLE_MCP, MIDDLE_PIP, MIDDLE_DIP, MIDDLE_TIP = 9, 10, 11, 12
RING_MCP, RING_PIP, RING_DIP, RING_TIP = 13, 14, 15, 16
PINKY_MCP, PINKY_PIP, PINKY_DIP, PINKY_TIP = 17, 18, 19, 20

FINGER_TIPS = (THUMB_TIP, INDEX_TIP, MIDDLE_TIP, RING_TIP, PINKY_TIP)
FINGER_PIPS = (THUMB_IP, INDEX_PIP, MIDDLE_PIP, RING_PIP, PINKY_PIP)
FINGER_MCPS = (THUMB_MCP, INDEX_MCP, MIDDLE_MCP, RING_MCP, PINKY_MCP)

LandmarkLike = Sequence[Sequence[float]]  # [[x,y,z], ...] length 21


def _dist(a: Sequence[float], b: Sequence[float]) -> float:
    return sum((float(a[i]) - float(b[i])) ** 2 for i in range(min(3, len(a), len(b)))) ** 0.5


def normalize_landmarks(landmarks: LandmarkLike) -> list[list[float]]:
    """Translate to wrist origin and scale by palm size (wrist→middle MCP)."""
    if len(landmarks) < 21:
        raise ValueError(f"Expected 21 landmarks, got {len(landmarks)}")
    wrist = landmarks[WRIST]
    palm = _dist(wrist, landmarks[MIDDLE_MCP]) or 1e-6
    out: list[list[float]] = []
    for lm in landmarks:
        out.append(
            [
                (float(lm[0]) - float(wrist[0])) / palm,
                (float(lm[1]) - float(wrist[1])) / palm,
                (float(lm[2]) - float(wrist[2])) / palm if len(lm) > 2 else 0.0,
            ]
        )
    return out


def finger_states(landmarks: LandmarkLike, *, normalized: bool = False) -> list[int]:
    """
    Return 5 binary finger states [thumb, index, middle, ring, pinky].
    1 = extended, 0 = curled. Uses tip-vs-PIP distance to wrist (thumb: tip vs IP).
    """
    pts = landmarks if normalized else normalize_landmarks(landmarks)
    wrist = pts[WRIST]
    states: list[int] = []
    for tip_i, pip_i in zip(FINGER_TIPS, FINGER_PIPS):
        tip_d = _dist(pts[tip_i], wrist)
        pip_d = _dist(pts[pip_i], wrist)
        # Thumb is shorter; lower threshold for extension.
        margin = 0.08 if tip_i == THUMB_TIP else 0.12
        states.append(1 if tip_d > pip_d + margin else 0)
    return states


def extract_features(landmarks: LandmarkLike) -> list[float]:
    """
    Flatten normalized xyz (63) + pairwise tip distances (10) + finger states (5) = 78 dims.
    """
    norm = normalize_landmarks(landmarks)
    flat: list[float] = []
    for p in norm:
        flat.extend(p[:3])

    tips = [norm[i] for i in FINGER_TIPS]
    for i in range(5):
        for j in range(i + 1, 5):
            flat.append(_dist(tips[i], tips[j]))

    flat.extend(float(s) for s in finger_states(norm, normalized=True))
    return flat


def cosine_distance(a: Sequence[float], b: Sequence[float]) -> float:
    if len(a) != len(b):
        raise ValueError("Feature vectors must match length")
    dot = sum(x * y for x, y in zip(a, b))
    na = sum(x * x for x in a) ** 0.5
    nb = sum(y * y for y in b) ** 0.5
    if na < 1e-9 or nb < 1e-9:
        return 1.0
    return 1.0 - (dot / (na * nb))


def euclidean(a: Sequence[float], b: Sequence[float]) -> float:
    return sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5
