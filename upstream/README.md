# SignBridge

**Webcam → Indian Sign Language → text** (and optional speech).

SignBridge is a privacy-first MVP that runs MediaPipe Hands in your browser, classifies static hand shapes on-device, and builds a live transcript. Nothing is uploaded. MIT open source — built by [Veliation AI](https://github.com/VeliationAI).

## v0.1 scope

| Included | Not yet (v0.2) |
|---|---|
| ISL alphabet **A–Z** (static fingerspelling) | Full dynamic two-handed sequence signs |
| Digits **0–9** | Facial grammar / non-manual markers |
| Starter words: **hello, thank you, yes, no, help, please** | Continuous sentence-level ISL |
| Live transcript · Clear · Backspace · Speak (TTS) | Production-grade trained ISL models |
| Demo mode (no camera) for walkthroughs | |

**Accuracy caveat:** v0.1 ships a lightweight **distance classifier** over **synthetic landmark prototypes** (plus a training script for real data). Recognition quality varies with lighting, camera angle, hand size, and signer variation. This is **not** a certified ISL interpreter.

## Quick start (browser)

```bash
pip install -e .
uvicorn web.app:app --reload --host 0.0.0.0 --port 8000
```

Open http://localhost:8000

1. Click **Allow camera** (or **Demo without camera**).
2. Hold each hand shape steady ~0.6s between letters.
3. Use **Speak** for browser speech synthesis.

### Demo script: H-E-L-L-O

1. Prefer **Demo without camera** for investor walkthroughs — it streams H→E→L→L→O into the transcript.
2. Or with a webcam: fingerspell **H**, pause, **E**, **L**, **L**, **O**.
3. Tap **Speak** to hear the result.

## Stack

- **Browser:** MediaPipe Tasks Vision HandLandmarker (21 landmarks, CPU) + JS distance classifier + `speechSynthesis`
- **Server:** FastAPI serves the static UI (`0.0.0.0:$PORT` on Render)
- **Optional desktop:** OpenCV + MediaPipe Python (`desktop/translate.py`)

## Desktop prototype

```bash
pip install -r desktop/requirements.txt
pip install -e .
python desktop/translate.py
```

## Retrain when you have real ISL landmarks

```bash
# JSONL: {"label":"H","landmarks":[[x,y,z],...]} × N
python scripts/train_knn.py data/samples.jsonl --out web/static/prototypes.json
```

Regenerate synthetic bank:

```bash
python scripts/generate_prototypes.py
```

## Tests

```bash
pip install -e ".[dev]"
pytest -q
```

## Deploy

`render.yaml` binds uvicorn to `0.0.0.0:$PORT`. Free web services spin down after inactivity; first request may be slow.

```bash
# Local Docker
docker build -t signbridge .
docker run -p 8000:8000 -e PORT=8000 signbridge
```

## License

MIT © SignBridge contributors · Product by Veliation AI
