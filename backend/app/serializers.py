"""Model -> plain dict helpers shared by routes and services."""
from .models import Candidate, Contact, Founder, Outreach, Startup
from .services.email_finder import STATUSES
from .services.email_finder import mail_provider


def startup_dict(s: Startup) -> dict:
    return {
        "id": s.id, "name": s.name, "industry": s.industry or "", "stage": s.stage or "",
        "location": s.location or "", "website": s.website or "", "domain": s.domain or "",
        "founded": s.founded, "description": s.description or "", "tags": s.tags or [],
        "skills": s.skills or [], "roles": s.roles or [], "selection_reason": s.selection_reason or "",
        "email_hook": s.email_hook or "",
        "source_url": s.source_url or "",
    }


EMAIL_SOURCE_LABELS = {
    "pattern": "Pattern inferred (not a confirmed address)",
    "published": "Publicly sourced",
    "provider": "From a verification provider",
}
EMAIL_METHOD = "Name patterns, RFC syntax check, live DNS MX lookup (no SMTP probing)"


def contact_dict(c: Contact | None) -> dict:
    if not c:
        return {"status": "unchecked", "status_label": STATUSES["unchecked"], "best_guess": "", "candidates": [],
                "mx_hosts": [], "notes": "", "checked_at": None}
    return {
        "status": c.status, "status_label": STATUSES.get(c.status, c.status), "best_guess": c.best_guess,
        "candidates": c.candidates or [], "email_source": c.email_source, "domain": c.domain,
        "source_label": EMAIL_SOURCE_LABELS.get(c.email_source, c.email_source), "method": EMAIL_METHOD,
        "mx_hosts": c.mx_hosts or [], "provider": mail_provider(c.mx_hosts or []),
        "notes": c.notes, "checked_at": c.checked_at.isoformat() if c.checked_at else None,
    }


def founder_dict(f: Founder, with_contact: bool = True) -> dict:
    d = {
        "id": f.id, "name": f.name, "role": f.role or "", "background": f.background or "",
        "education": f.education or "", "previous_companies": f.previous_companies or [],
        "source_url": f.source_url or "", "startup": startup_dict(f.startup),
    }
    if with_contact:
        d["contact"] = contact_dict(f.contact)
    return d


def candidate_dict(c: Candidate) -> dict:
    p = c.preference
    return {
        "id": c.id, "name": c.name, "email": c.email, "phone": c.phone, "location": c.location,
        "headline": c.headline, "education": c.education or [], "experience": c.experience or [],
        "projects": c.projects or [], "skills": c.skills or [], "interests": c.interests or [],
        "links": c.links or [], "summary": c.summary or "",
        "hometown": c.hometown or "", "high_school": c.high_school or "", "activities": c.activities or [],
        "resume": {"filename": c.resume_filename, "size": c.resume_size or 0,
                   "uploaded_at": c.resume_uploaded_at.isoformat() if c.resume_uploaded_at else None}
        if c.resume_filename else None,
        "preferences": {
            "preferred_role": p.preferred_role, "industries": p.industries or [], "locations": p.locations or [],
            "work_mode": p.work_mode, "stages": p.stages or [], "goal": p.goal,
        } if p else None,
    }


def outreach_dict(o: Outreach, include_events: bool = True) -> dict:
    d = {
        "id": o.id, "candidate_id": o.candidate_id, "founder_id": o.founder_id, "status": o.status,
        "saved": o.saved, "match_score": o.match_score, "subject": o.subject, "body": o.body, "tone": o.tone,
        "generated_by": o.generated_by, "personalization": o.personalization or [], "notes": o.notes,
        "created_at": o.created_at.isoformat() if o.created_at else None,
        "updated_at": o.updated_at.isoformat() if o.updated_at else None,
        "sent_at": o.sent_at.isoformat() if o.sent_at else None,
        "replied_at": o.replied_at.isoformat() if o.replied_at else None,
        "meeting_at": o.meeting_at.isoformat() if o.meeting_at else None,
        "founder": founder_dict(o.founder, with_contact=False) if o.founder else None,
    }
    d["messages"] = [{"kind": m.kind, "subject": m.subject, "body": m.body, "tone": m.tone,
                      "generated_by": m.generated_by, "sent_at": m.sent_at.isoformat() if m.sent_at else None,
                      "updated_at": m.updated_at.isoformat() if m.updated_at else None} for m in o.messages]
    if include_events:
        d["events"] = [{"kind": e.kind, "detail": e.detail, "created_at": e.created_at.isoformat()} for e in o.events]
    return d
