from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from signbridge import __version__
from signbridge.classifier import DistanceClassifier
from signbridge.prototypes import all_labels

ROOT = Path(__file__).resolve().parent

app = FastAPI(title="SignBridge", version=__version__)
app.mount("/static", StaticFiles(directory=str(ROOT / "static")), name="static")
templates = Jinja2Templates(directory=str(ROOT / "templates"))

_classifier: DistanceClassifier | None = None


def get_classifier() -> DistanceClassifier:
    global _classifier
    if _classifier is None:
        _classifier = DistanceClassifier()
    return _classifier


@app.get("/", response_class=HTMLResponse)
async def home(request: Request) -> HTMLResponse:
    return templates.TemplateResponse(
        request,
        "index.html",
        {
            "title": "SignBridge",
            "version": __version__,
            "labels": all_labels(),
        },
    )


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok", "product": "signbridge", "version": __version__}


@app.get("/api/vocab")
async def api_vocab() -> JSONResponse:
    clf = get_classifier()
    return JSONResponse(
        {
            "letters": [c for c in clf.labels() if len(c) == 1 and c.isalpha()],
            "digits": [c for c in clf.labels() if c.isdigit()],
            "words": [c for c in clf.labels() if len(c) > 1],
            "caveat": (
                "v0.1 uses synthetic landmark prototypes plus client-side MediaPipe Hands. "
                "Accuracy varies by lighting, skin tone, camera angle, and signer. "
                "Not a clinical or certified ISL interpreter."
            ),
        }
    )


@app.post("/api/predict")
async def api_predict(body: dict) -> JSONResponse:
    """Optional server-side predict for landmarks JSON (desktop / tests)."""
    landmarks = body.get("landmarks")
    if not landmarks or len(landmarks) < 21:
        return JSONResponse({"error": "Expected landmarks: 21 × [x,y,z]"}, status_code=400)
    pred = get_classifier().predict_landmarks(landmarks)
    return JSONResponse(pred.to_dict())


def create_app() -> FastAPI:
    return app
