from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Candidate, Founder, Outreach
from ..schemas import GenerateEmailIn, TestSendIn, UpdateDraftIn
from ..serializers import candidate_dict, founder_dict, outreach_dict
from ..services import email_writer
from ..services.email_sender import SendBlocked, SendFailed, send_test_email
from .founders import matches_for
from .outreach import get_or_create, log

router = APIRouter(prefix="/api/emails", tags=["emails"])


@router.post("/generate")
def generate(body: GenerateEmailIn, db: Session = Depends(get_db)):
    cand = db.get(Candidate, body.candidate_id)
    founder = db.get(Founder, body.founder_id)
    if not cand or not founder:
        raise HTTPException(404, "Profile or founder not found")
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
def get_draft(oid: int, db: Session = Depends(get_db)):
    o = db.get(Outreach, oid)
    if not o:
        raise HTTPException(404, "Draft not found")
    return outreach_dict(o)


@router.put("/{oid}")
def update_draft(oid: int, body: UpdateDraftIn, db: Session = Depends(get_db)):
    o = db.get(Outreach, oid)
    if not o:
        raise HTTPException(404, "Draft not found")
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


@router.post("/{oid}/test-send")
def test_send(oid: int, body: TestSendIn, db: Session = Depends(get_db)):
    o = db.get(Outreach, oid)
    if not o:
        raise HTTPException(404, "Draft not found")
    if not o.subject or not o.body:
        raise HTTPException(400, "Draft is empty.")
    f = o.founder
    try:
        res = send_test_email(o.subject, o.body, recipient=body.recipient,
                              founder_label=f"{f.name} ({f.startup.name})")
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
    log(db, o, "test_sent", f"Delivered to test inbox {res['recipient']}")
    db.commit()
    db.refresh(o)
    return {**outreach_dict(o), "delivered_to": res["recipient"]}
