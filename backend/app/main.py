import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from . import ai
from .api import admin, chat, public
from .config import config
from .database import get_db, is_sqlite
from .security import rate_limit, require_admin
from .seed import prepare_database

log = logging.getLogger("support")
if not log.handlers:  # show token counts and fallback reasons in the console
    log.addHandler(logging.StreamHandler())
    log.setLevel(logging.INFO)
key = config.groq_api_key
log.info("Groq key loaded: %s, length %d, starts with gsk_: %s",
         "yes" if key else "no", len(key), "yes" if key.startswith("gsk_") else "no")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if is_sqlite:
        prepare_database()
    yield


app = FastAPI(title="AI Customer Support API", lifespan=lifespan)
STATIC = Path(__file__).parent / "static"


@app.middleware("http")
async def guard(request: Request, call_next):
    length = request.headers.get("content-length", "0")
    if length.isdigit() and int(length) > (
        6_000_000 if request.url.path == "/api/admin/knowledge/upload" else 1_000_000
    ):
        return JSONResponse({"detail": "Request too large"}, 413)
    try:
        response = await call_next(request)
    except Exception:
        log.exception("Unhandled error")
        response = JSONResponse({"detail": "Something went wrong"}, 500)
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


# Added last so it wraps everything, including error responses.
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.cors_origins,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "X-Admin-Key"],
)

app.include_router(admin.router)
app.include_router(public.router)
app.include_router(chat.router)


@app.get("/widget.js", include_in_schema=False)
def widget_script():
    return FileResponse(
        STATIC / "widget.js",
        media_type="text/javascript",
        headers={"Cache-Control": "public, max-age=300"},
    )


@app.get("/demo", include_in_schema=False)
def widget_demo():
    return FileResponse(STATIC / "demo.html")


@app.get("/api/ai/status", dependencies=[Depends(require_admin), Depends(rate_limit)])
def ai_status(db=Depends(get_db)):
    return {"status": ai.check_status(admin.load_settings(db).ai_model)}


@app.get("/api/health")
def health():
    return {"status": "ok"}
