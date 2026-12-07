import json
import mimetypes
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import config
from .database import SessionLocal
from .models import Founder, Startup
from .routes import emails, founders, outreach, profiles
from .security import candidate_for_token, session_token
from .seed import ensure_seeded
from .services import dev_inbox, llm, textsim

# Windows' registry often lacks these, so FileResponse would send application/octet-stream.
for _type, _ext in (("image/webp", ".webp"), ("image/svg+xml", ".svg"), ("text/javascript", ".js")):
    mimetypes.add_type(_type, _ext)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_seeded()
    print("Local test inbox:", dev_inbox.start())
    yield
    dev_inbox.stop()


app = FastAPI(title="FounderConnect API", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])


class TextGZip(GZipMiddleware):
    """Compress HTML, JS, CSS and JSON. Video and images are already compressed, and gzipping the
    video would break the byte-range requests browsers use to seek."""
    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"].endswith((".mp4", ".jpg", ".png", ".webp", ".pdf")):
            await self.app(scope, receive, send)
        else:
            await super().__call__(scope, receive, send)


app.add_middleware(TextGZip, minimum_size=1024)

for r in (profiles.router, founders.router, outreach.router, emails.router):
    app.include_router(r)


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/system/status")
def system_status():
    db = SessionLocal()
    try:
        counts = {"startups": db.query(Startup).count(), "founders": db.query(Founder).count()}
    finally:
        db.close()
    return {
        "llm": llm.status(),
        "semantic_method": textsim.method_name(),
        "smtp": {"host": config.SMTP_HOST, "port": config.SMTP_PORT,
                 "local": config.SMTP_MODE == "capture" or config.SMTP_HOST in ("localhost", "127.0.0.1"),
                 "mode": config.SMTP_MODE,
                 "dev_inbox": dev_inbox.state()},
        "test_recipient": config.TEST_RECIPIENT,
        "hosting": "vercel" if config.ON_VERCEL else "local",
        # SQLite in /tmp on Vercel lives only as long as one function instance.
        "storage": "ephemeral" if config.ON_VERCEL and config.DATABASE_URL.startswith("sqlite") else "persistent",
        "data": {**counts,
                 "sources_checked_at": _read_json("source_check.json").get("checked_at"),
                 "emails_checked_at": _read_json("email_checks.json").get("checked_at")},
    }


@app.get("/api/dev/inbox")
def dev_inbox_messages(token: str = Depends(session_token)):
    """Test emails sent from this session, as caught by the built-in SMTP catcher or
    stored in capture mode (empty when an external SMTP server is used)."""
    db = SessionLocal()
    try:
        cand = candidate_for_token(db, token)
    finally:
        db.close()
    return dev_inbox.list_messages(candidate_id=cand.id)


def _read_json(name: str) -> dict:
    try:
        return json.loads((config.DATA_DIR / name).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


# Serve the built frontend (npm run build) from the same process, so a single
# `uvicorn app.main:app` is a complete deployment. In dev, Vite serves the UI.
if config.FRONTEND_DIST.exists():
    class HashedAssets(StaticFiles):
        """Vite puts a content hash in every asset name, so browsers may cache them for a year."""
        async def get_response(self, path, scope):
            response = await super().get_response(path, scope)
            if response.status_code == 200:
                response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
            return response

    app.mount("/assets", HashedAssets(directory=config.FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        if full_path.startswith("api/"):
            from fastapi import HTTPException
            raise HTTPException(404, "Not found")
        target = config.FRONTEND_DIST / full_path
        if full_path and target.is_file() and config.FRONTEND_DIST in target.resolve().parents:
            return FileResponse(target)
        return FileResponse(config.FRONTEND_DIST / "index.html")
