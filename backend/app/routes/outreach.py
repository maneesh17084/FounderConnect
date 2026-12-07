import csv
import io
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Candidate, Founder, Outreach, OutreachEvent
from ..schemas import SaveFounderIn, StatusIn
from ..security import require_candidate, require_outreach, session_token
from ..serializers import outreach_dict
from .founders import matches_for

router = APIRouter(prefix="/api", tags=["outreach"])

STATUS_LABELS = {"saved": "Saved", "draft": "Draft", "test_sent": "Test sent", "follow_up": "Follow up",
                 "replied": "Replied", "meeting": "Meeting booked", "no_response": "No response", "closed": "Closed"}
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
    if body.status in ("replied", "meeting", "no_response", "follow_up") and not o.sent_at:
        raise HTTPException(400, "This email has not been sent yet.")
    prev = o.status
    o.status = body.status
    now = datetime.now(timezone.utc)
    if body.status in ("replied", "meeting") and not o.replied_at:
        o.replied_at = now          # a booked meeting implies they replied
    if body.status == "meeting" and not o.meeting_at:
        o.meeting_at = now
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
    replied = counts["replied"] + counts["meeting"]  # a booked meeting is a reply too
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


def _utc(dt):
    return dt.replace(tzinfo=timezone.utc) if dt is not None and dt.tzinfo is None else dt


@router.get("/analytics/{candidate_id}")
def analytics(candidate_id: int, days: int = Query(30, ge=0, le=3650), db: Session = Depends(get_db),
              token: str = Depends(session_token)):
    """Sends, replies and meetings over a date range (days=0 means all time), with a
    per-day (<= 31 days) or per-week series for the chart."""
    require_candidate(db, candidate_id, token)
    rows = db.query(Outreach).filter_by(candidate_id=candidate_id).all()
    now = datetime.now(timezone.utc)
    events = [(e.kind, _utc(e.created_at)) for o in rows for e in o.events]
    stamps = [t for _, t in events] + [_utc(o.replied_at) for o in rows if o.replied_at] +              [_utc(o.meeting_at) for o in rows if o.meeting_at]
    # The range is whole calendar days ending today ("7 days" = today and the 6 before it), so the
    # totals cover exactly the days the chart shows and always equal the sum of its bars.
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    if days:
        start = today - timedelta(days=days - 1)
    else:
        start = min(stamps).replace(hour=0, minute=0, second=0, microsecond=0) if stamps else today
    in_range = lambda t: t is not None and start <= t <= now  # noqa: E731
    sends = [t for k, t in events if k in ("test_sent", "follow_up_sent", "thank_you_sent") and in_range(t)]
    first_sends = [t for k, t in events if k == "test_sent" and in_range(t)]
    replies = [_utc(o.replied_at) for o in rows if in_range(_utc(o.replied_at))]
    meetings = [_utc(o.meeting_at) for o in rows if in_range(_utc(o.meeting_at))]
    drafts = [t for k, t in events if k == "draft_created" and in_range(t)]
    contacted = len({o.id for o in rows if o.sent_at and in_range(_utc(o.sent_at))})

    span = (today - start).days + 1  # number of calendar days shown, ending today
    step = timedelta(days=1) if span <= 31 else timedelta(days=7)
    buckets = -(-span // step.days)  # enough buckets to cover every day in the range (the last ends today)
    series, cur = [], today + timedelta(days=1) - step * buckets
    while cur <= now:
        nxt = cur + step
        count = lambda ts: sum(1 for t in ts if cur <= t < nxt)  # noqa: E731
        series.append({"start": cur.date().isoformat(), "sent": count(sends), "replies": count(replies),
                       "meetings": count(meetings)})
        cur = nxt
    return {
        "days": days, "bucket": "day" if step.days == 1 else "week",
        "totals": {"drafts": len(drafts), "emails_sent": len(sends), "founders_contacted": contacted,
                   "first_emails": len(first_sends), "replies": len(replies), "meetings": len(meetings),
                   "reply_rate": round(len(replies) / contacted * 100) if contacted else None,
                   "meeting_rate": round(len(meetings) / contacted * 100) if contacted else None},
        "series": series,
    }
