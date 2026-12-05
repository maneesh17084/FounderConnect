from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from ..config import MAX_UPLOAD_BYTES
from ..database import get_db
from ..models import Candidate, Preference
from ..schemas import CandidateIn, PreferencesIn
from ..serializers import candidate_dict
from ..services.resume_parser import ResumeError, extract_text, parse_resume_text
from ..services.skills import normalize_skills

router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.post("/upload")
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


@router.post("")
def create_profile(body: CandidateIn, db: Session = Depends(get_db)):
    c = Candidate()
    _apply(c, body)
    db.add(c)
    db.commit()
    db.refresh(c)
    return candidate_dict(c)


def _get(db: Session, cid: int) -> Candidate:
    c = db.get(Candidate, cid)
    if not c:
        raise HTTPException(404, "Profile not found")
    return c


@router.get("/{cid}")
def get_profile(cid: int, db: Session = Depends(get_db)):
    return candidate_dict(_get(db, cid))


@router.put("/{cid}")
def update_profile(cid: int, body: CandidateIn, db: Session = Depends(get_db)):
    c = _get(db, cid)
    _apply(c, body)
    db.commit()
    db.refresh(c)
    return candidate_dict(c)


@router.put("/{cid}/preferences")
def save_preferences(cid: int, body: PreferencesIn, db: Session = Depends(get_db)):
    c = _get(db, cid)
    p = c.preference or Preference(candidate_id=c.id)
    for k, v in body.model_dump().items():
        setattr(p, k, v)
    db.add(p)
    db.commit()
    db.refresh(c)
    return candidate_dict(c)
