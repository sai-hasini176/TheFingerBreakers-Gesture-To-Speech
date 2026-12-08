#!/usr/bin/env python3
"""Desktop SignBridge prototype: OpenCV + MediaPipe Hands + distance classifier.

Requires: pip install -r desktop/requirements.txt
Run from repo root: python desktop/translate.py
Press q to quit, c to clear transcript, backspace to delete.
"""

from __future__ import annotations

import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

import cv2  # noqa: E402
import mediapipe as mp  # noqa: E402

from signbridge.classifier import DistanceClassifier  # noqa: E402
from signbridge.prototypes import load_bank  # noqa: E402

HOLD_S = 0.65
COOLDOWN_S = 0.5
MIN_CONF = 0.28


def main() -> None:
    bank = load_bank()
    clf = DistanceClassifier(bank)
    mp_hands = mp.solutions.hands
    mp_draw = mp.solutions.drawing_utils

    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        print("Could not open webcam. Exiting.")
        sys.exit(1)

    transcript = ""
    hold_label = None
    hold_t0 = 0.0
    last_commit = 0.0
    last_token = ""

    with mp_hands.Hands(
        static_image_mode=False,
        max_num_hands=1,
        min_detection_confidence=0.6,
        min_tracking_confidence=0.5,
    ) as hands:
        print("SignBridge desktop — q quit · c clear · backspace delete")
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            frame = cv2.flip(frame, 1)
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            result = hands.process(rgb)

            label_show = "—"
            if result.multi_hand_landmarks:
                hand = result.multi_hand_landmarks[0]
                mp_draw.draw_landmarks(frame, hand, mp_hands.HAND_CONNECTIONS)
                landmarks = [[lm.x, lm.y, lm.z] for lm in hand.landmark]
                pred = clf.predict_landmarks(landmarks)
                now = time.time()
                if pred.label != "?" and pred.confidence >= MIN_CONF:
                    label_show = pred.label
                    if pred.label != hold_label:
                        hold_label = pred.label
                        hold_t0 = now
                    elif now - hold_t0 >= HOLD_S and now - last_commit >= COOLDOWN_S:
                        if not (pred.label == last_token and now - last_commit < COOLDOWN_S + 0.2):
                            if len(pred.label) == 1:
                                transcript += pred.label
                            else:
                                transcript += (" " if transcript and not transcript.endswith(" ") else "") + pred.label + " "
                            last_token = pred.label
                            last_commit = now
                            hold_t0 = now
                else:
                    hold_label = None
            else:
                hold_label = None

            cv2.putText(frame, f"Sign: {label_show}", (20, 40), cv2.FONT_HERSHEY_SIMPLEX, 1.1, (111, 159, 134), 2)
            cv2.putText(frame, transcript[-60:], (20, frame.shape[0] - 24), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (214, 196, 168), 2)
            cv2.imshow("SignBridge Desktop", frame)

            key = cv2.waitKey(1) & 0xFF
            if key == ord("q"):
                break
            if key == ord("c"):
                transcript = ""
            if key in (8, 127):
                transcript = transcript[:-1]

    cap.release()
    cv2.destroyAllWindows()
    print("Transcript:", transcript)


if __name__ == "__main__":
    main()
