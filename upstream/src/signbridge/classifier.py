"""Distance / kNN classifier over landmark feature prototypes."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Sequence

from .features import cosine_distance, euclidean, extract_features, finger_states
from .prototypes import load_bank


@dataclass(frozen=True)
class Prediction:
    label: str
    confidence: float
    kind: str  # letter | digit | word | unknown
    distance: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "label": self.label,
            "confidence": round(self.confidence, 4),
            "kind": self.kind,
            "distance": round(self.distance, 4),
        }


class DistanceClassifier:
    """Nearest-prototype classifier with optional finger-state gating."""

    def __init__(
        self,
        bank: dict[str, Any] | None = None,
        *,
        metric: str = "euclidean",
        max_distance: float = 4.5,
        word_boost: float = 0.92,
    ) -> None:
        self.bank = bank or load_bank()
        self.metric = metric
        self.max_distance = max_distance
        self.word_boost = word_boost
        self._entries: list[tuple[str, str, list[float]]] = []
        for label, payload in self.bank.get("labels", {}).items():
            feats = list(payload["features"])
            kind = str(payload.get("kind", "letter"))
            self._entries.append((label, kind, feats))

    def _distance(self, a: Sequence[float], b: Sequence[float]) -> float:
        if self.metric == "cosine":
            return cosine_distance(a, b)
        return euclidean(a, b)

    def predict_features(self, features: Sequence[float]) -> Prediction:
        if not self._entries:
            return Prediction("?", 0.0, "unknown", 999.0)

        scored: list[tuple[float, str, str]] = []
        for label, kind, proto in self._entries:
            d = self._distance(features, proto)
            # Prefer words slightly when nearly tied (static word poses)
            if kind == "word":
                d *= self.word_boost
            scored.append((d, label, kind))

        scored.sort(key=lambda t: t[0])
        best_d, best_label, best_kind = scored[0]
        second = scored[1][0] if len(scored) > 1 else best_d + 1.0

        if best_d > self.max_distance:
            return Prediction("?", 0.0, "unknown", best_d)

        # Confidence from margin + absolute distance
        margin = max(0.0, second - best_d)
        conf = max(0.0, min(1.0, (1.0 - best_d / self.max_distance) * 0.7 + margin * 0.25))
        return Prediction(best_label, conf, best_kind, best_d)

    def predict_landmarks(self, landmarks: Sequence[Sequence[float]]) -> Prediction:
        feats = extract_features(landmarks)
        pred = self.predict_features(feats)
        # Light consistency check: open hand should not be a fist letter
        states = finger_states(landmarks)
        extended = sum(states)
        if pred.label in {"A", "E", "S", "M", "N", "T"} and extended >= 4:
            return Prediction("?", 0.0, "unknown", pred.distance)
        if pred.label == "5" and extended <= 2:
            return Prediction("?", 0.0, "unknown", pred.distance)
        return pred

    def labels(self) -> list[str]:
        return [e[0] for e in self._entries]
