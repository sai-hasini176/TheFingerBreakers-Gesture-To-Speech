#!/usr/bin/env python3
"""Regenerate web/static/prototypes.json from synthetic pose specs."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from signbridge.prototypes import save_bank  # noqa: E402


def main() -> None:
    path = save_bank()
    print(f"Wrote {path}")


if __name__ == "__main__":
    main()
