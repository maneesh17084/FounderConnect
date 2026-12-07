from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response
from sqlalchemy.orm import Session

from .. import config
from ..config import MAX_UPLOAD_BYTES
from ..database import get_db
from ..models import Candidate, Preference
from ..ratelimit import limit
from ..schemas import CandidateIn, PreferencesIn
from ..security import new_token, require_candidate, session_token
from ..serializers import candidate_dict
from ..services import dev_inbox
from ..services.resume_parser import ResumeError, extract_text, parse_resume_text
from ..services.skills import normalize_skills

router = APIRouter(prefix="/api", tags=["profile"])

DEMO_RESUME = config.DATA_DIR / "sample_resumes" / "sample_resume_aarav.pdf"
# The answers a demo user would give to the personal questions (the CV doesn't contain them).
DEMO_PERSONAL = {"hometown": "Chennai", "high_school": "Kendriya Vidyalaya IIT Chennai",
                 "activities": ["Chess", "Open-source contributions", "Long-distance running"]}
DEMO_PREFERENCES = {
    "preferred_role": "Full-Stack Developer", "industries": ["AI / ML", "Developer Tools", "FinTech"],
    "locations": ["Bengaluru"], "work_mode": "Hybrid", "stages": [], "goal": "internship",
}


MIME = {".pdf": "application/pdf",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}


async def _read_cv(file: UploadFile, allowed=(".pdf", ".docx", ".txt")) -> tuple[str, bytes, str]:
    """Validate an uploaded CV (extension, size, magic bytes, readable). Returns (name, bytes, text)."""
    name = (file.filename or "").lower()
    if not name.endswith(allowed):
        raise HTTPException(400, "Unsupported file type. Upload a PDF or DOCX.")
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "File is larger than 4 MB.")
    if not data:
        raise HTTPException(400, "The file is empty.")
    try:
        text = extract_text(name, data)
    except ResumeError as e:
        raise HTTPException(422, str(e))
    return name, data, text


def _store_cv(c: Candidate, filename: str, data: bytes):
    # Keep only a plain base name: no path, quotes or control characters (it goes into headers).
    safe = "".join(ch for ch in Path(filename.replace(chr(92), "/")).name if ch.isprintable() and ch != chr(34))[:120]
    safe = safe or "cv.pdf"
    c.resume_filename, c.resume_data, c.resume_size = safe, data, len(data)
    c.resume_mime = MIME[Path(safe.lower()).suffix]
    c.resume_uploaded_at = datetime.now(timezone.utc)


@router.post("/profile/upload", dependencies=[limit("upload", 10, 60)])
async def upload_resume(file: UploadFile = File(...)):
    """Parse a CV and return an editable draft profile. Nothing is stored by this call;
    the file is kept only if the client then sends it to PUT /profile/{cid}/resume."""
    _name, _data, text = await _read_cv(file)
    return parse_resume_text(text)


@router.put("/profile/{cid}/resume", dependencies=[limit("upload", 10, 60)])
async def attach_resume(cid: int, file: UploadFile = File(...), db: Session = Depends(get_db),
                        token: str = Depends(session_token)):
    """Keep the CV file with the profile so it can be attached to test emails (PDF or DOCX)."""
    c = require_candidate(db, cid, token)
    _name, data, _text = await _read_cv(file, allowed=(".pdf", ".docx"))
    _store_cv(c, file.filename or "cv.pdf", data)
    db.commit()
    db.refresh(c)
    return candidate_dict(c)


@router.get("/profile/{cid}/resume")
def download_resume(cid: int, db: Session = Depends(get_db), token: str = Depends(session_token)):
    c = require_candidate(db, cid, token)
    if not c.resume_filename:
        raise HTTPException(404, "No CV stored")
    return Response(c.resume_data, media_type=c.resume_mime,
                    headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(c.resume_filename)}"})


@router.delete("/profile/{cid}/resume")
def remove_resume(cid: int, db: Session = Depends(get_db), token: str = Depends(session_token)):
    c = require_candidate(db, cid, token)
    c.resume_filename, c.resume_mime, c.resume_size, c.resume_data, c.resume_uploaded_at = "", "", 0, None, None
    db.commit()
    db.refresh(c)
    return candidate_dict(c)


def _apply(c: Candidate, body: CandidateIn):
    data = body.model_dump()
    data["skills"] = normalize_skills(data["skills"])
    for k, v in data.items():
        setattr(c, k, v)


def _create(db: Session, body: CandidateIn, prefs: dict | None = None, cv: tuple[str, bytes] | None = None) -> dict:
    token, token_hash = new_token()
    c = Candidate(session_hash=token_hash)
    _apply(c, body)
    if cv:
        _store_cv(c, *cv)
    db.add(c)
    db.flush()
    if prefs:
        db.add(Preference(candidate_id=c.id, **prefs))
    db.commit()
    db.refresh(c)
    # The token is returned exactly once; only its hash is stored.
    return {**candidate_dict(c), "session_token": token}


@router.post("/profile", dependencies=[limit("profile", 20, 3600)])
def create_profile(body: CandidateIn, db: Session = Depends(get_db)):
    return _create(db, body)


@router.post("/demo", dependencies=[limit("profile", 20, 3600)])
def start_demo(db: Session = Depends(get_db)):
    """One-click demo: a fresh session for the fictional sample candidate, parsed
    from the bundled sample CV through the same parser as a real upload."""
    try:
        data = DEMO_RESUME.read_bytes()
        parsed = parse_resume_text(extract_text(DEMO_RESUME.name, data))
    except (OSError, ResumeError) as e:
        raise HTTPException(500, f"Sample CV unavailable: {e}")
    parsed.pop("_meta", None)
    parsed.update(DEMO_PERSONAL)
    return _create(db, CandidateIn(**parsed), prefs=DEMO_PREFERENCES, cv=(DEMO_RESUME.name, data))


@router.get("/profile/{cid}")
def get_profile(cid: int, db: Session = Depends(get_db), token: str = Depends(session_token)):
    return candidate_dict(require_candidate(db, cid, token))


@router.put("/profile/{cid}")
def update_profile(cid: int, body: CandidateIn, db: Session = Depends(get_db), token: str = Depends(session_token)):
    c = require_candidate(db, cid, token)
    _apply(c, body)
    db.commit()
    db.refresh(c)
    return candidate_dict(c)


@router.put("/profile/{cid}/preferences")
def save_preferences(cid: int, body: PreferencesIn, db: Session = Depends(get_db),
                     token: str = Depends(session_token)):
    c = require_candidate(db, cid, token)
    p = c.preference or Preference(candidate_id=c.id)
    for k, v in body.model_dump().items():
        setattr(p, k, v)
    db.add(p)
    db.commit()
    db.refresh(c)
    return candidate_dict(c)


@router.delete("/profile/{cid}")
def delete_profile(cid: int, db: Session = Depends(get_db), token: str = Depends(session_token)):
    """Delete the profile with all its drafts and outreach history."""
    c = require_candidate(db, cid, token)
    db.delete(c)
    db.commit()
    dev_inbox.delete_for(cid)  # its test emails (with the CV attached) go too
    return {"ok": True}
