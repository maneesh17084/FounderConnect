import re

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..models import Candidate, Contact, Founder, Outreach
from ..ratelimit import limit
from ..security import require_candidate, session_token
from ..serializers import candidate_dict, founder_dict, outreach_dict
from ..services.email_finder import find_email, forget_domain
from ..services.matching import rank_founders

router = APIRouter(prefix="/api", tags=["founders"])


def all_founders(db: Session) -> list[Founder]:
    return db.query(Founder).options(joinedload(Founder.startup), joinedload(Founder.contact)).order_by(Founder.id).all()


def matches_query(f: dict, q: str) -> bool:
    """Search box: every word typed must start a word somewhere in the founder's name and role, or the
    startup's name, industry, city, stage, tags or description. "ai" finds "Sarvam AI" but not "Chennai";
    "fintech bengaluru" finds fintech founders in Bengaluru."""
    terms = re.findall(r"\w+", q.lower())
    if not terms:
        return True
    s = f["startup"]
    hay = " ".join([f["name"], f["role"], s["name"], s["industry"], s["location"], s["stage"],
                    " ".join(s["tags"]), s["description"]]).lower()
    words = re.findall(r"\w+", hay)
    return all(any(w.startswith(t) for w in words) for t in terms)


def matches_for(db: Session, cand: Candidate) -> tuple[list[dict], dict[int, dict]]:
    founders = all_founders(db)
    fdicts = {f.id: founder_dict(f) for f in founders}
    c = candidate_dict(cand)
    ranked = rank_founders(c, c["preferences"] or {}, list(fdicts.values()))
    return ranked, fdicts


@router.get("/founders")
def list_founders(q: str = "", industry: str = "", db: Session = Depends(get_db)):
    out = []
    for f in all_founders(db):
        d = founder_dict(f)
        if not matches_query(d, q):
            continue
        if industry and d["startup"]["industry"] != industry:
            continue
        out.append(d)
    return out


@router.get("/founders/{fid}")
def get_founder(fid: int, candidate_id: int | None = None, db: Session = Depends(get_db),
                token: str = Depends(session_token)):
    f = db.get(Founder, fid)
    if not f:
        raise HTTPException(404, "Founder not found")
    d = founder_dict(f)
    d["cofounders"] = [{"id": o.id, "name": o.name, "role": o.role} for o in f.startup.founders if o.id != f.id]
    d["match"] = None
    d["outreach"] = None
    d["team_outreach"] = []
    if candidate_id:
        cand = require_candidate(db, candidate_id, token)
        ranked, _ = matches_for(db, cand)
        d["match"] = next((m for m in ranked if m["founder_id"] == fid), None)
        d["rank"] = next((i + 1 for i, m in enumerate(ranked) if m["founder_id"] == fid), None)
        d["total"] = len(ranked)
        o = db.query(Outreach).filter_by(candidate_id=candidate_id, founder_id=fid).first()
        d["outreach"] = outreach_dict(o) if o else None
        # Duplicate-outreach guard: has this candidate already written to a co-founder?
        team_ids = [c["id"] for c in d["cofounders"]]
        if team_ids:
            for t in (db.query(Outreach).filter(Outreach.candidate_id == candidate_id,
                                                Outreach.founder_id.in_(team_ids), Outreach.status != "saved")):
                d["team_outreach"].append({"founder_id": t.founder_id, "name": t.founder.name, "status": t.status,
                                           "sent_at": t.sent_at.isoformat() if t.sent_at else None})
    return d


@router.post("/founders/{fid}/recheck-email", dependencies=[limit("recheck", 10, 60)])
def recheck_email(fid: int, db: Session = Depends(get_db)):
    f = db.get(Founder, fid)
    if not f:
        raise HTTPException(404, "Founder not found")
    forget_domain(f.startup.domain)  # always a live lookup, never the snapshot
    res = find_email(f.name, f.startup.domain, dns_checks=True)
    c = f.contact or Contact(founder_id=f.id)
    c.best_guess, c.candidates, c.status = res["best_guess"], res["candidates"], res["status"]
    c.mx_hosts, c.notes, c.domain, c.checked_at = res["mx_hosts"], res["notes"], f.startup.domain, res.get("checked_at")
    db.add(c)
    db.commit()
    db.refresh(f)
    return founder_dict(f)["contact"]


@router.get("/matches/{candidate_id}")
def get_matches(candidate_id: int, q: str = "", industry: str = "", location: str = "", stage: str = "",
                min_score: int = Query(0, ge=0, le=100), saved_only: bool = False,
                shared_only: bool = False, sort: str = Query("match", pattern="^(match|connection|fit)$"),
                db: Session = Depends(get_db), token: str = Depends(session_token)):
    cand = require_candidate(db, candidate_id, token)
    ranked, fdicts = matches_for(db, cand)
    ranks = {m["founder_id"]: i for i, m in enumerate(ranked, start=1)}  # overall rank is always by match score
    if sort == "connection":
        ranked = sorted(ranked, key=lambda m: (-m["connection"], -len(m["shared_background"]), -m["match_score"]))
    elif sort == "fit":
        ranked = sorted(ranked, key=lambda m: (-m["career_fit"], -m["match_score"]))
    outreach = {o.founder_id: o for o in db.query(Outreach).filter_by(candidate_id=candidate_id)}
    out = []
    for m in ranked:
        rank = ranks[m["founder_id"]]
        f = fdicts[m["founder_id"]]
        s = f["startup"]
        if not matches_query(f, q):
            continue
        if industry and s["industry"] != industry:
            continue
        if location and location.lower() not in s["location"].lower():
            continue
        if stage and s["stage"] != stage:
            continue
        if m["match_score"] < min_score:
            continue
        if shared_only and not m["shared_background"]:
            continue
        o = outreach.get(f["id"])
        if saved_only and not (o and o.saved):
            continue
        out.append({**m, "rank": rank, "founder": f,
                    "outreach": {"id": o.id, "status": o.status, "saved": o.saved} if o else None})
    return {"total": len(ranked), "count": len(out), "results": out}
