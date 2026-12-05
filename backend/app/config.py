"""Central configuration, read from environment variables (and a local .env file).

Secrets (SMTP password etc.) live only in .env, which is git-ignored.
"""
import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
DATA_DIR = ROOT_DIR / "data"
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"

# .env may live in the repo root or in backend/
load_dotenv(ROOT_DIR / ".env")
load_dotenv(BACKEND_DIR / ".env")


def _bool(name: str, default: bool = False) -> bool:
    return os.getenv(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


# Vercel sets VERCEL=1. Its functions have a read-only filesystem except /tmp,
# no long-running processes and no local Ollama, so some defaults change there.
ON_VERCEL = bool(os.getenv("VERCEL"))
WRITABLE_DIR = Path("/tmp") if ON_VERCEL else BACKEND_DIR


def _db_url() -> str:
    url = os.getenv("DATABASE_URL", "").strip() or f"sqlite:///{(WRITABLE_DIR / 'founderconnect.db').as_posix()}"
    # Hosted Postgres (Neon, Supabase...) hands out postgres:// or postgresql:// URLs; use psycopg 3.
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


DATABASE_URL = _db_url()

# Local LLM (optional). If Ollama is not running, the app falls back to
# deterministic, clearly-labelled templates built from verified facts.
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
LLM_ENABLED = _bool("LLM_ENABLED", not ON_VERCEL)

# Email sending. Defaults point at Mailpit (local SMTP catcher on :1025).
SMTP_HOST = os.getenv("SMTP_HOST", "localhost")
SMTP_PORT = int(os.getenv("SMTP_PORT", "1025"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_USE_TLS = _bool("SMTP_USE_TLS", False)
SMTP_USE_SSL = _bool("SMTP_USE_SSL", False)
SENDER_EMAIL = os.getenv("SENDER_EMAIL", "founderconnect@localhost")
# Start the built-in local SMTP catcher (Mailpit stand-in) when SMTP is localhost.
DEV_SMTP = _bool("DEV_SMTP", not ON_VERCEL)
# How test sends are delivered:
#   smtp    - through SMTP_HOST (Gmail, Mailpit, or the built-in catcher)
#   capture - no network at all: the message is written straight to the test inbox
#             folder and shown under Outreach -> Test inbox. Default on Vercel
#             when no SMTP account is configured.
SMTP_MODE = os.getenv("SMTP_MODE", "capture" if ON_VERCEL and not SMTP_USER else "smtp").strip().lower()
DEV_INBOX_DIR = Path(os.getenv("DEV_INBOX_DIR", str(WRITABLE_DIR / "dev_inbox")))
# The ONLY address the backend will ever send to. Enforced server-side.
TEST_RECIPIENT = os.getenv("TEST_RECIPIENT", "").strip() or (
    "test-inbox@founderconnect.local" if SMTP_MODE == "capture" else "")

# Email-finding: DNS MX checks during seeding (set to false when offline).
EMAIL_DNS_CHECKS = _bool("EMAIL_DNS_CHECKS", True)
# Seed from data/email_checks.json (a dated snapshot of the MX lookups) instead of
# doing live DNS on every cold start. "Re-check" in the UI always runs live.
EMAIL_DNS_SNAPSHOT = _bool("EMAIL_DNS_SNAPSHOT", True)

# Per-IP request limits on uploads, email generation and test sends.
RATE_LIMITS = _bool("RATE_LIMITS", True)

# 4 MB: Vercel rejects request bodies over 4.5 MB, and a CV is far smaller.
MAX_UPLOAD_BYTES = 4 * 1024 * 1024
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]
