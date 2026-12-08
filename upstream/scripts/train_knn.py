#!/usr/bin/env python3
"""Fit a prototype bank from labeled landmark JSON when real ISL data is available.

Expected input JSONL (one sample per line):
  {"label": "H", "landmarks": [[x,y,z], ... 21 points]}

Usage:
  python scripts/train_knn.py data/samples.jsonl --out web/static/prototypes.json
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from signbridge.features import extract_features  # noqa: E402


def mean_vec(rows: list[list[float]]) -> list[float]:
    n = len(rows)
    dim = len(rows[0])
    out = [0.0] * dim
    for row in rows:
        for i, v in enumerate(row):
            out[i] += v
    return [v / n for v in out]


def main() -> None:
    parser = argparse.ArgumentParser(description="Train SignBridge prototypes from JSONL")
    parser.add_argument("jsonl", type=Path, help="Labeled landmarks JSONL")
    parser.add_argument("--out", type=Path, default=ROOT / "web" / "static" / "prototypes.json")
    args = parser.parse_args()

    by_label: dict[str, list[list[float]]] = defaultdict(list)
    landmarks_by_label: dict[str, list[list[list[float]]]] = defaultdict(list)

    with args.jsonl.open(encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            label = str(row["label"]).strip()
            landmarks = row["landmarks"]
            feats = extract_features(landmarks)
            by_label[label].append(feats)
            landmarks_by_label[label].append(landmarks)

    bank: dict = {"version": "0.1.0-trained", "labels": {}, "meta": {}}
    for label, feats_list in sorted(by_label.items()):
        mean_f = mean_vec(feats_list)
        # Keep a representative landmark set (first sample)
        lm = landmarks_by_label[label][0]
        kind = "word" if len(label) > 1 and not label.isdigit() else ("digit" if label.isdigit() else "letter")
        bank["labels"][label] = {"kind": kind, "landmarks": lm, "features": mean_f}
        bank["meta"][label] = {"kind": kind, "n_samples": len(feats_list)}

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(bank), encoding="utf-8")
    print(f"Trained {len(bank['labels'])} labels → {args.out}")


if __name__ == "__main__":
    main()
