from __future__ import annotations

from signbridge.classifier import DistanceClassifier
from signbridge.prototypes import (
    DIGIT_POSES,
    LETTER_POSES,
    WORD_POSES,
    build_prototype_bank,
    synthesize_landmarks,
)


def test_classifier_recovers_own_prototypes():
    bank = build_prototype_bank()
    clf = DistanceClassifier(bank, max_distance=6.0)
    for label, spec in list(LETTER_POSES.items())[:8]:
        pred = clf.predict_landmarks(synthesize_landmarks(spec))
        assert pred.label == label, f"expected {label}, got {pred.label}"
        assert pred.confidence > 0.2


def test_digit_and_word_labels():
    bank = build_prototype_bank()
    clf = DistanceClassifier(bank, max_distance=6.0)
    assert clf.predict_landmarks(synthesize_landmarks(DIGIT_POSES["5"])).label == "5"
    assert clf.predict_landmarks(synthesize_landmarks(WORD_POSES["hello"])).label == "hello"


def test_unknown_when_far():
    bank = build_prototype_bank()
    clf = DistanceClassifier(bank, max_distance=0.01)
    pred = clf.predict_landmarks(synthesize_landmarks(LETTER_POSES["B"]))
    # With tiny threshold, even own prototype may pass; force garbage landmarks
    garbage = [[0.01 * i, 0.02 * i, 0.0] for i in range(21)]
    pred = clf.predict_landmarks(garbage)
    assert pred.label == "?" or pred.confidence < 0.5


def test_prediction_dict():
    clf = DistanceClassifier(build_prototype_bank())
    d = clf.predict_landmarks(synthesize_landmarks(LETTER_POSES["H"])).to_dict()
    assert set(d) >= {"label", "confidence", "kind", "distance"}
