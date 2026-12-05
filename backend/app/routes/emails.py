from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Candidate, Founder, Outreach
from ..ratelimit import limit
from ..schemas import GenerateEmailIn, TestSendIn, UpdateDraftIn
from ..security import require_candidate, require_outreach, session_token
from ..serializers import candidate_dict, founder_dict, outreach_dict
from ..services import email_writer
from ..services.email_sender import SendBlocked, SendFailed, send_test_email
from .founders import matches_for
from .outreach import get_or_create, log

router = APIRouter(prefix="/api/emails", tags=["emails"])


@router.post("/generate", dependencies=[limit("generate", 30, 60)])
def generate(body: GenerateEmailIn, db: Session = Depends(get_db), token: str = Depends(session_token)):
    cand = require_candidate(db, body.candidate_id, token)
    founder = db.get(Founder, body.founder_id)
    if not founder:
        raise HTTPException(404, "Founder not found")
    if cand.preference is None:
        raise HTTPException(400, "Set your preferences first.")
    ranked, _ = matches_for(db, cand)
    match = next((m for m in ranked if m["founder_id"] == founder.id), None)
    cd = candidate_dict(cand)
    result = email_writer.generate(cd, founder_dict(founder), match, tone=body.tone,
                                   goal=cd["preferences"]["goal"], preferred_role=cd["preferences"]["preferred_role"])
    o = get_or_create(db, cand.id, founder.id, match["match_score"] if match else 0)
    had_draft = bool(o.body)
    o.subject, o.body, o.tone = result["subject"], result["body"], body.tone
    o.generated_by, o.personalization = result["generated_by"], result["personalization"]
    if o.status == "saved":
        o.status = "draft"
    if match:
        o.match_score = match["match_score"]
    log(db, o, "draft_regenerated" if had_draft else "draft_created",
        f"{result['generated_by']}, tone: {body.tone}")
    db.commit()
    db.refresh(o)
    return {**outreach_dict(o), "warnings": result["warnings"], "facts": result["facts"]}


@router.get("/{oid}")
def get_draft(oid: int, db: Session = Depends(get_db), token: str = Depends(session_token)):
    o = require_outreach(db, oid, token, "Draft")
    return outreach_dict(o)


@router.put("/{oid}")
def update_draft(oid: int, body: UpdateDraftIn, db: Session = Depends(get_db), token: str = Depends(session_token)):
    o = require_outreach(db, oid, token, "Draft")
    changed = (o.subject, o.body) != (body.subject, body.body)
    o.subject, o.body = body.subject.strip(), body.body.strip()
    if body.tone:
        o.tone = body.tone
    if o.status == "saved":
        o.status = "draft"
    if changed:
        log(db, o, "draft_edited", f"{len(o.body.split())} words")
    db.commit()
    db.refresh(o)
    return outreach_dict(o)


@router.post("/{oid}/test-send", dependencies=[limit("send", 5, 60), limit("send-hour", 30, 3600)])
def test_send(oid: int, body: TestSendIn, db: Session = Depends(get_db), token: str = Depends(session_token)):
    o = require_outreach(db, oid, token, "Draft")
    if not o.subject or not o.body:
        raise HTTPException(400, "Draft is empty.")
    f = o.founder
    try:
        cand = db.get(Candidate, o.candidate_id)
        attachment = ((cand.resume_filename, cand.resume_mime, cand.resume_data)
                      if body.attach_resume and cand.resume_filename and cand.resume_data else None)
        res = send_test_email(o.subject, o.body, recipient=body.recipient,
                              founder_label=f"{f.name} ({f.startup.name})", candidate_id=o.candidate_id,
                              attachment=attachment)
    except SendBlocked as e:
        log(db, o, "send_blocked", str(e))
        db.commit()
        raise HTTPException(403, str(e))
    except SendFailed as e:
        log(db, o, "send_failed", str(e))
        db.commit()
        raise HTTPException(502, str(e))
    o.status = "test_sent"
    o.sent_at = datetime.now(timezone.utc)
    log(db, o, "test_sent", f"Delivered to test inbox {res['recipient']}"
        + (f", with {res['attachment']} attached" if res.get("attachment") else ", no attachment"))
    db.commit()
    db.refresh(o)
    return {**outreach_dict(o), "delivered_to": res["recipient"], "attachment": res.get("attachment")}
