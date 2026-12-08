from __future__ import annotations

from signbridge.features import (
    cosine_distance,
    euclidean,
    extract_features,
    finger_states,
    normalize_landmarks,
)
from signbridge.prototypes import synthesize_landmarks, LETTER_POSES, DIGIT_POSES


def test_normalize_centers_wrist():
    lm = synthesize_landmarks(LETTER_POSES["L"])
    norm = normalize_landmarks(lm)
    assert abs(norm[0][0]) < 1e-9
    assert abs(norm[0][1]) < 1e-9


def test_extract_features_length():
    lm = synthesize_landmarks(LETTER_POSES["A"])
    feats = extract_features(lm)
    assert len(feats) == 63 + 10 + 5


def test_finger_states_open_vs_fist():
    open5 = synthesize_landmarks(DIGIT_POSES["5"])
    fist = synthesize_landmarks(LETTER_POSES["A"])
    assert sum(finger_states(open5)) >= 4
    assert sum(finger_states(fist)) <= 2


def test_distances():
    a = [1.0, 0.0, 0.0]
    b = [0.0, 1.0, 0.0]
    assert euclidean(a, b) == 2**0.5
    assert 0.9 < cosine_distance(a, b) <= 1.0
