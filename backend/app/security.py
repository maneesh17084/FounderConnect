"""Anonymous session ownership for candidate data.

There is no sign-up. When a profile is created the server returns a random
session token once; only its SHA-256 hash is stored. Every request that reads or
changes a candidate's profile, matches, drafts or outreach must send the token
in the X-Session-Token header. A wrong or missing token gets the same 404 as a
profile that does not exist, so ids cannot be probed.
"""
import hashlib
import hmac
import secrets

from fastapi import Header, HTTPException
from sqlalchemy.orm import Session

from .models import Candidate, Outreach


def new_token() -> tuple[str, str]:
    token = secrets.token_urlsafe(32)
    return token, hash_token(token)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def session_token(x_session_token: str = Header(default="", alias="X-Session-Token")) -> str:
    return x_session_token.strip()


def _owns(c: Candidate | None, token: str) -> bool:
    return bool(c and c.session_hash and token and hmac.compare_digest(c.session_hash, hash_token(token)))


def require_candidate(db: Session, candidate_id: int, token: str) -> Candidate:
    c = db.get(Candidate, candidate_id)
    if not _owns(c, token):
        raise HTTPException(404, "Profile not found")
    return c


def candidate_for_token(db: Session, token: str) -> Candidate:
    c = db.query(Candidate).filter_by(session_hash=hash_token(token)).first() if token else None
    if not c:
        raise HTTPException(404, "Profile not found")
    return c


def require_outreach(db: Session, oid: int, token: str, label: str = "Outreach record") -> Outreach:
    o = db.get(Outreach, oid)
    if not o or not _owns(db.get(Candidate, o.candidate_id), token):
        raise HTTPException(404, f"{label} not found")
    return o
