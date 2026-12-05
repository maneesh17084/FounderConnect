"""Vercel serverless entry point for the FastAPI backend.

vercel.json rewrites every /api/* request to this function. The original path
(/api/matches/1, ...) is passed through unchanged, so FastAPI routes as usual.
The built React app is served by Vercel's CDN from frontend/dist.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.main import app  # noqa: E402
from app.seed import ensure_seeded  # noqa: E402

# Seed at import (once per cold start) as well as in the lifespan hook, so the
# data is there even if the platform does not send ASGI lifespan events.
# Idempotent: it does nothing when the tables already have rows.
ensure_seeded()

__all__ = ["app"]
