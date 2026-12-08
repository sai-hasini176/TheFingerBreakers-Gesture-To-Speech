from pathlib import Path
import mimetypes

# Windows registry MIME mappings must not determine ES module / WASM types.
for extension, content_type in [(".js", "application/javascript"), (".mjs", "application/javascript"), (".wasm", "application/wasm")]:
    mimetypes.add_type(content_type, extension)
from fastapi import FastAPI
from starlette.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
ROOT=Path(__file__).resolve().parent
app=FastAPI(title="The Finger Breakers", docs_url=None, redoc_url=None, openapi_url=None)
@app.middleware("http")
async def headers(request, call_next):
    response=await call_next(request)
    if request.url.path.startswith("/static/") and response.status_code in (200, 206, 304):
        extension = Path(request.url.path).suffix.lower()
        content_type = {".js": "application/javascript", ".mjs": "application/javascript", ".wasm": "application/wasm"}.get(extension)
        if content_type:
            response.headers["Content-Type"] = content_type
    response.headers["X-Content-Type-Options"]="nosniff"
    response.headers["Referrer-Policy"]="no-referrer"
    response.headers["Permissions-Policy"]="camera=(self), microphone=()"
    response.headers["Cache-Control"]="no-store"
    response.headers["Content-Security-Policy"]="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; object-src 'none'"
    return response
@app.get("/")
def home():return FileResponse(ROOT/"web/index.html")
@app.get("/health")
def health():return {"status":"ok","mode":"user-trained-gesture-to-voice","version":"2.0.1"}
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])
app.mount("/static",StaticFiles(directory=ROOT/"web"),name="static")
