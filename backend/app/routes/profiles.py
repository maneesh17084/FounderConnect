from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from .. import config
from ..config import MAX_UPLOAD_BYTES
from ..database import get_db
from ..models import Candidate, Preference
from ..ratelimit import limit
from ..schemas import CandidateIn, PreferencesIn
from ..security import new_token, require_candidate, session_token
from ..serializers import candidate_dict
from ..services.resume_parser import ResumeError, extract_text, parse_resume_text
from ..services.skills import normalize_skills

router = APIRouter(prefix="/api", tags=["profile"])

DEMO_RESUME = config.DATA_DIR / "sample_resumes" / "sample_resume_aarav.pdf"
DEMO_PREFERENCES = {
    "preferred_role": "Full-Stack Developer", "industries": ["AI / ML", "Developer Tools", "FinTech"],
    "locations": ["Bengaluru"], "work_mode": "Hybrid", "stages": [], "goal": "internship",
}


@router.post("/profile/upload", dependencies=[limit("upload", 10, 60)])
async def upload_resume(file: UploadFile = File(...)):
    """Parse a CV and return an editable draft profile. Nothing is stored."""
    name = (file.filename or "").lower()
    if not name.endswith((".pdf", ".docx", ".txt")):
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
    return parse_resume_text(text)


def _apply(c: Candidate, body: CandidateIn):
    data = body.model_dump()
    data["skills"] = normalize_skills(data["skills"])
    for k, v in data.items():
        setattr(c, k, v)


def _create(db: Session, body: CandidateIn, prefs: dict | None = None) -> dict:
    token, token_hash = new_token()
    c = Candidate(session_hash=token_hash)
    _apply(c, body)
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
        parsed = parse_resume_text(extract_text(DEMO_RESUME.name, DEMO_RESUME.read_bytes()))
    except (OSError, ResumeError) as e:
        raise HTTPException(500, f"Sample CV unavailable: {e}")
    parsed.pop("_meta", None)
    return _create(db, CandidateIn(**parsed), prefs=DEMO_PREFERENCES)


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
    return {"ok": True}
