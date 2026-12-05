from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Candidate, Founder, Outreach, OutreachMessage
from ..ratelimit import limit
from ..schemas import (BatchGenerateIn, GenerateEmailIn, MessageGenerateIn, MessageKind, MessageUpdateIn,
                       TestSendIn, UpdateDraftIn)
from ..security import require_candidate, require_outreach, session_token
from ..serializers import candidate_dict, founder_dict, outreach_dict
from ..services import email_writer
from ..services.email_sender import SendBlocked, SendFailed, send_test_email
from .founders import matches_for
from .outreach import get_or_create, log

router = APIRouter(prefix="/api/emails", tags=["emails"])

KIND_LABEL = {"follow_up": "Follow-up", "thank_you": "Thank-you"}


def _draft_for(db: Session, cand: Candidate, founder: Founder, ranked: list[dict], tone: str) -> tuple[Outreach, dict]:
    """Write (or rewrite) the first email to one founder and store it on the outreach record."""
    match = next((m for m in ranked if m["founder_id"] == founder.id), None)
    cd = candidate_dict(cand)
    result = email_writer.generate(cd, founder_dict(founder), match, tone=tone,
                                   goal=cd["preferences"]["goal"], preferred_role=cd["preferences"]["preferred_role"])
    o = get_or_create(db, cand.id, founder.id, match["match_score"] if match else 0)
    had_draft = bool(o.body)
    o.subject, o.body, o.tone = result["subject"], result["body"], tone
    o.generated_by, o.personalization = result["generated_by"], result["personalization"]
    if o.status == "saved":
        o.status = "draft"
    if match:
        o.match_score = match["match_score"]
    log(db, o, "draft_regenerated" if had_draft else "draft_created", f"{result['generated_by']}, tone: {tone}")
    return o, result


def _with_prefs(db: Session, candidate_id: int, token: str) -> Candidate:
    cand = require_candidate(db, candidate_id, token)
    if cand.preference is None:
        raise HTTPException(400, "Set your preferences first.")
    return cand


@router.post("/generate", dependencies=[limit("generate", 30, 60)])
def generate(body: GenerateEmailIn, db: Session = Depends(get_db), token: str = Depends(session_token)):
    cand = _with_prefs(db, body.candidate_id, token)
    founder = db.get(Founder, body.founder_id)
    if not founder:
        raise HTTPException(404, "Founder not found")
    ranked, _ = matches_for(db, cand)
    o, result = _draft_for(db, cand, founder, ranked, body.tone)
    db.commit()
    db.refresh(o)
    return {**outreach_dict(o), "warnings": result["warnings"], "facts": result["facts"]}


@router.post("/batch", dependencies=[limit("batch", 20, 60)])
def generate_batch(body: BatchGenerateIn, db: Session = Depends(get_db), token: str = Depends(session_token)):
    """Draft first emails for several founders at once (the client sends small chunks and
    shows progress). Existing drafts are kept unless overwrite is set."""
    cand = _with_prefs(db, body.candidate_id, token)
    ranked, _ = matches_for(db, cand)
    existing = {o.founder_id: o for o in db.query(Outreach).filter(
        Outreach.candidate_id == cand.id, Outreach.founder_id.in_(body.founder_ids))}
    results = []
    for fid in dict.fromkeys(body.founder_ids):
        founder = db.get(Founder, fid)
        if not founder:
            results.append({"founder_id": fid, "status": "not_found"})
            continue
        o = existing.get(fid)
        if o and o.body and not body.overwrite:
            results.append({"founder_id": fid, "name": founder.name, "outreach_id": o.id, "status": "kept"})
            continue
        o, res = _draft_for(db, cand, founder, ranked, body.tone)
        db.flush()
        results.append({"founder_id": fid, "name": founder.name, "outreach_id": o.id, "status": "drafted",
                        "generated_by": res["generated_by"], "warnings": res["warnings"]})
    db.commit()
    return {"drafted": sum(r["status"] == "drafted" for r in results),
            "kept": sum(r["status"] == "kept" for r in results), "results": results}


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


def _send(db: Session, o: Outreach, subject: str, body: str, req: TestSendIn, kind: str = "first") -> dict:
    """Test-send one email of the thread (never to the founder) and log the outcome."""
    f = o.founder
    cand = db.get(Candidate, o.candidate_id)
    attachment = ((cand.resume_filename, cand.resume_mime, cand.resume_data)
                  if req.attach_resume and cand.resume_filename and cand.resume_data else None)
    prefix = "" if kind == "first" else f"{KIND_LABEL[kind]} "
    try:
        res = send_test_email(subject, body, recipient=req.recipient, founder_label=f"{f.name} ({f.startup.name})",
                              candidate_id=o.candidate_id, attachment=attachment)
    except SendBlocked as e:
        log(db, o, "send_blocked", prefix + str(e))
        db.commit()
        raise HTTPException(403, str(e))
    except SendFailed as e:
        log(db, o, "send_failed", prefix + str(e))
        db.commit()
        raise HTTPException(502, str(e))
    detail = f"Delivered to test inbox {res['recipient']}" + (
        f", with {res['attachment']} attached" if res.get("attachment") else ", no attachment")
    log(db, o, "test_sent" if kind == "first" else f"{kind}_sent", detail)
    return res


@router.post("/{oid}/test-send", dependencies=[limit("send", 5, 60), limit("send-hour", 30, 3600)])
def test_send(oid: int, body: TestSendIn, db: Session = Depends(get_db), token: str = Depends(session_token)):
    o = require_outreach(db, oid, token, "Draft")
    if not o.subject or not o.body:
        raise HTTPException(400, "Draft is empty.")
    res = _send(db, o, o.subject, o.body, body)
    if o.status in ("saved", "draft"):   # re-sending later must not undo "Replied" or "Meeting booked"
        o.status = "test_sent"
    o.sent_at = o.sent_at or datetime.now(timezone.utc)
    db.commit()
    db.refresh(o)
    return {**outreach_dict(o), "delivered_to": res["recipient"], "attachment": res.get("attachment")}


# --- Follow-up and thank-you emails --------------------------------------------------

def _message_allowed(o: Outreach, kind: str):
    if kind == "follow_up" and not o.sent_at:
        raise HTTPException(400, "Send the first email before writing a follow-up.")
    if kind == "thank_you" and o.status not in ("replied", "meeting", "closed"):
        raise HTTPException(400, "A thank-you note comes after they reply or you meet. Update the status first.")


def _message(o: Outreach, kind: str) -> OutreachMessage:
    m = next((m for m in o.messages if m.kind == kind), None)
    if not m:
        raise HTTPException(404, f"No {KIND_LABEL[kind].lower()} draft yet.")
    return m


@router.post("/{oid}/messages", dependencies=[limit("generate", 30, 60)])
def generate_message(oid: int, body: MessageGenerateIn, db: Session = Depends(get_db),
                     token: str = Depends(session_token)):
    o = require_outreach(db, oid, token, "Draft")
    _message_allowed(o, body.kind)
    cand = db.get(Candidate, o.candidate_id)
    cd = candidate_dict(cand)
    prefs = cd["preferences"] or {"goal": "internship", "preferred_role": ""}
    ranked, _ = matches_for(db, cand)
    match = next((m for m in ranked if m["founder_id"] == o.founder_id), None)
    res = email_writer.generate_message(body.kind, cd, founder_dict(o.founder), match, o.subject, body.tone,
                                        prefs["goal"], prefs["preferred_role"])
    m = next((m for m in o.messages if m.kind == body.kind), None)
    if m is None:
        m = OutreachMessage(kind=body.kind)
        o.messages.append(m)
    m.subject, m.body, m.tone, m.generated_by = res["subject"], res["body"], body.tone, res["generated_by"]
    log(db, o, f"{body.kind}_drafted", f"template, tone: {body.tone}")
    db.commit()
    db.refresh(o)
    return {**outreach_dict(o), "warnings": res["warnings"]}


@router.put("/{oid}/messages/{kind}")
def update_message(oid: int, kind: MessageKind, body: MessageUpdateIn, db: Session = Depends(get_db),
                   token: str = Depends(session_token)):
    o = require_outreach(db, oid, token, "Draft")
    m = _message(o, kind)
    m.subject, m.body = body.subject.strip(), body.body.strip()
    db.commit()
    db.refresh(o)
    return outreach_dict(o)


@router.post("/{oid}/messages/{kind}/test-send", dependencies=[limit("send", 5, 60), limit("send-hour", 30, 3600)])
def send_message(oid: int, kind: MessageKind, body: TestSendIn, db: Session = Depends(get_db),
                 token: str = Depends(session_token)):
    o = require_outreach(db, oid, token, "Draft")
    _message_allowed(o, kind)
    m = _message(o, kind)
    res = _send(db, o, m.subject, m.body, body, kind)
    m.sent_at = datetime.now(timezone.utc)
    if kind == "follow_up" and o.status in ("test_sent", "no_response"):
        o.status = "follow_up"
    db.commit()
    db.refresh(o)
    return {**outreach_dict(o), "delivered_to": res["recipient"], "attachment": res.get("attachment")}
