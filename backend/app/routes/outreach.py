import csv
import io
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Candidate, Founder, Outreach, OutreachEvent
from ..schemas import SaveFounderIn, StatusIn
from ..security import require_candidate, require_outreach, session_token
from ..serializers import outreach_dict
from .founders import matches_for

router = APIRouter(prefix="/api", tags=["outreach"])

STATUS_LABELS = {"saved": "Saved", "draft": "Draft", "test_sent": "Test sent", "replied": "Replied",
                 "follow_up": "Follow up", "no_response": "No response", "closed": "Closed"}
FOLLOW_UP_AFTER = timedelta(days=5)


def get_or_create(db: Session, candidate_id: int, founder_id: int, match_score: int = 0) -> Outreach:
    if not db.get(Candidate, candidate_id):
        raise HTTPException(404, "Profile not found")
    if not db.get(Founder, founder_id):
        raise HTTPException(404, "Founder not found")
    o = db.query(Outreach).filter_by(candidate_id=candidate_id, founder_id=founder_id).first()
    if not o:
        o = Outreach(candidate_id=candidate_id, founder_id=founder_id, status="saved", saved=False,
                     match_score=match_score)
        db.add(o)
        db.flush()
    return o


def log(db: Session, o: Outreach, kind: str, detail: str = ""):
    db.add(OutreachEvent(outreach_id=o.id, kind=kind, detail=detail))


def _score(db: Session, candidate_id: int, founder_id: int) -> int:
    cand = db.get(Candidate, candidate_id)
    ranked, _ = matches_for(db, cand)
    return next((m["match_score"] for m in ranked if m["founder_id"] == founder_id), 0)


@router.post("/saved")
def toggle_saved(body: SaveFounderIn, db: Session = Depends(get_db), token: str = Depends(session_token)):
    require_candidate(db, body.candidate_id, token)
    o = get_or_create(db, body.candidate_id, body.founder_id)
    o.saved = not o.saved
    if not o.match_score:
        o.match_score = _score(db, body.candidate_id, body.founder_id)
    log(db, o, "saved" if o.saved else "unsaved")
    db.commit()
    db.refresh(o)
    return outreach_dict(o)


def _tracked(db: Session, candidate_id: int) -> list[Outreach]:
    return (db.query(Outreach).filter_by(candidate_id=candidate_id)
            .filter((Outreach.saved.is_(True)) | (Outreach.status != "saved"))
            .order_by(Outreach.updated_at.desc()).all())


@router.get("/outreach/{candidate_id}/export.csv")
def export_outreach(candidate_id: int, db: Session = Depends(get_db), token: str = Depends(session_token)):
    """The candidate's outreach records as CSV (opens in Excel / Google Sheets)."""
    require_candidate(db, candidate_id, token)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["founder", "role", "startup", "industry", "match_score", "status", "saved", "subject", "body",
                "tone", "written_by", "test_sent_at", "updated_at", "notes", "founder_source"])
    for o in _tracked(db, candidate_id):
        f = o.founder
        w.writerow([f.name, f.role, f.startup.name, f.startup.industry, o.match_score,
                    STATUS_LABELS.get(o.status, o.status), "yes" if o.saved else "no", o.subject, o.body, o.tone,
                    o.generated_by, o.sent_at.isoformat() if o.sent_at else "",
                    o.updated_at.isoformat() if o.updated_at else "", o.notes, f.source_url])
    return Response("\ufeff" + buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="founderconnect-outreach.csv"'})


@router.get("/outreach/{candidate_id}")
def list_outreach(candidate_id: int, db: Session = Depends(get_db), token: str = Depends(session_token)):
    require_candidate(db, candidate_id, token)
    rows = _tracked(db, candidate_id)
    now = datetime.now(timezone.utc)
    out = []
    for o in rows:
        d = outreach_dict(o)
        sent = o.sent_at.replace(tzinfo=timezone.utc) if o.sent_at and o.sent_at.tzinfo is None else o.sent_at
        d["follow_up_due"] = bool(o.status == "test_sent" and sent and now - sent > FOLLOW_UP_AFTER)
        out.append(d)
    return out


@router.patch("/outreach/{oid}/status")
def set_status(oid: int, body: StatusIn, db: Session = Depends(get_db), token: str = Depends(session_token)):
    o = require_outreach(db, oid, token)
    if body.status == "test_sent" and not o.sent_at:
        raise HTTPException(400, "Use 'Send test email' to mark as sent; status is only set after a real SMTP submission.")
    if body.status in ("replied", "no_response", "follow_up") and not o.sent_at:
        raise HTTPException(400, "This email has not been sent yet.")
    prev = o.status
    o.status = body.status
    if body.note:
        o.notes = ((o.notes + "\n") if o.notes else "") + body.note
    log(db, o, "status_changed", f"{STATUS_LABELS.get(prev, prev)} → {STATUS_LABELS[body.status]}"
        + (f": {body.note}" if body.note else ""))
    db.commit()
    db.refresh(o)
    return outreach_dict(o)


@router.delete("/outreach/{oid}")
def delete_outreach(oid: int, db: Session = Depends(get_db), token: str = Depends(session_token)):
    o = require_outreach(db, oid, token)
    db.delete(o)
    db.commit()
    return {"ok": True}


@router.get("/dashboard/{candidate_id}")
def dashboard(candidate_id: int, db: Session = Depends(get_db), token: str = Depends(session_token)):
    cand = require_candidate(db, candidate_id, token)
    ranked, fdicts = matches_for(db, cand)
    rows = db.query(Outreach).filter_by(candidate_id=candidate_id).all()
    counts = {k: 0 for k in STATUS_LABELS}
    for o in rows:
        if o.saved or o.status != "saved":
            counts[o.status] += 1
    sent = [o for o in rows if o.sent_at]
    replied = counts["replied"]
    top = []
    for m in ranked[:5]:
        f = fdicts[m["founder_id"]]
        top.append({"founder_id": f["id"], "name": f["name"], "role": f["role"], "startup": f["startup"]["name"],
                    "industry": f["startup"]["industry"], "match_score": m["match_score"],
                    "reason": m["reasons"][0] if m["reasons"] else ""})
    recent = (db.query(Outreach).filter_by(candidate_id=candidate_id).filter(Outreach.status != "saved")
              .order_by(Outreach.updated_at.desc()).limit(5).all())
    return {
        "matches": len([m for m in ranked if m["match_score"] >= 50]),
        "total_founders": len(ranked),
        "saved": len([o for o in rows if o.saved]),
        "drafts": counts["draft"],
        "sent": len(sent),
        "replied": replied,
        "reply_rate": round(replied / len(sent) * 100) if sent else None,
        "by_status": counts,
        "top_matches": top,
        "recent": [outreach_dict(o, include_events=False) for o in recent],
        "industries": sorted({fdicts[m["founder_id"]]["startup"]["industry"] for m in ranked[:10]}),
    }
