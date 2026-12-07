"""Load data/startups.csv + data/founders.csv into the database and run the
free email-finding pipeline (pattern generation + MX checks) for each founder.

Idempotent: rows are upserted by id. Run via `python -m app.seed [--reset] [--no-dns]`
from backend/, or automatically on first API start when the DB is empty.
"""
import argparse
import csv
import json
from datetime import datetime, timezone

from sqlalchemy import inspect, text

from . import config
from .database import Base, SessionLocal, engine
from .models import Contact, Founder, Startup
from .services import email_finder
from .services.email_finder import find_email

SNAPSHOT = config.DATA_DIR / "email_checks.json"


def _split(v: str) -> list[str]:
    return [x.strip() for x in (v or "").split(";") if x.strip()]


def load_csv(name: str) -> list[dict]:
    with open(config.DATA_DIR / name, newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def seed(reset: bool = False, dns_checks: bool | None = None, verbose: bool = True) -> dict:
    dns_checks = config.EMAIL_DNS_CHECKS if dns_checks is None else dns_checks
    if reset:
        Base.metadata.drop_all(bind=engine)
    create_schema()
    if dns_checks and config.EMAIL_DNS_SNAPSHOT:
        email_finder.load_snapshot(SNAPSHOT)
    db = SessionLocal()
    try:
        for row in load_csv("startups.csv"):
            s = db.get(Startup, int(row["id"])) or Startup(id=int(row["id"]))
            s.name, s.industry, s.stage, s.location = row["name"], row["industry"], row["stage"], row["location"]
            s.website, s.domain, s.founded = row["website"], row["domain"], int(row["founded"] or 0) or None
            s.description, s.selection_reason, s.source_url = row["description"], row["selection_reason"], row["source_url"]
            s.email_hook = row.get("email_hook", "")
            s.tags, s.skills, s.roles = _split(row["tags"]), _split(row["skills"]), _split(row["roles"])
            db.merge(s)
        db.commit()

        stats = {"startups": db.query(Startup).count(), "founders": 0, "email_status": {}}
        for row in load_csv("founders.csv"):
            f = db.get(Founder, int(row["id"])) or Founder(id=int(row["id"]))
            f.startup_id, f.name, f.role = int(row["startup_id"]), row["name"], row["role"]
            f.background, f.education, f.source_url = row["background"], row["education"], row["source_url"]
            f.previous_companies = _split(row["previous_companies"])
            f = db.merge(f)
            db.flush()
            startup = db.get(Startup, f.startup_id)
            contact = db.query(Contact).filter_by(founder_id=f.id).first()
            if contact is None or contact.status == "unchecked" or reset:
                res = find_email(f.name, startup.domain, dns_checks=dns_checks)
                contact = contact or Contact(founder_id=f.id)
                contact.best_guess, contact.candidates = res["best_guess"], res["candidates"]
                contact.status, contact.mx_hosts, contact.notes = res["status"], res["mx_hosts"], res["notes"]
                contact.domain, contact.email_source, contact.checked_at = startup.domain, "pattern", res.get("checked_at")
                db.add(contact)
            stats["email_status"][contact.status] = stats["email_status"].get(contact.status, 0) + 1
            stats["founders"] += 1
        db.commit()
        if verbose:
            print(f"Seeded {stats['startups']} startups, {stats['founders']} founders. Email statuses: {stats['email_status']}")
        return stats
    finally:
        db.close()


def create_schema():
    """create_all plus the additive column migrations added after the first release."""
    Base.metadata.create_all(bind=engine)
    pg = engine.dialect.name == "postgresql"
    blob, stamp, js = ("BYTEA", "TIMESTAMP WITH TIME ZONE", "JSON") if pg else ("BLOB", "DATETIME", "JSON")
    added = {
        "candidates": {"session_hash": "VARCHAR(64) DEFAULT ''", "resume_filename": "VARCHAR DEFAULT ''",
                       "resume_mime": "VARCHAR DEFAULT ''", "resume_size": "INTEGER DEFAULT 0",
                       "resume_uploaded_at": stamp, "resume_data": blob, "hometown": "VARCHAR DEFAULT ''",
                       "high_school": "VARCHAR DEFAULT ''", "activities": js},
        "outreach": {"replied_at": stamp, "meeting_at": stamp},
    }
    insp = inspect(engine)
    with engine.begin() as conn:
        for table, columns in added.items():
            have = {c["name"] for c in insp.get_columns(table)}
            for name, ddl in columns.items():
                if name not in have:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))


def write_snapshot() -> dict:
    """Run live MX lookups for every startup domain and store them, dated, in data/email_checks.json."""
    domains = sorted({r["domain"] for r in load_csv("startups.csv") if r["domain"]})
    out = {}
    for d in domains:
        email_finder.forget_domain(d)
        status, hosts = email_finder.check_domain(d)
        out[d] = {"status": status, "mx_hosts": hosts, "provider": email_finder.mail_provider(hosts),
                  "checked_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    snap = {"checked_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "method": "DNS MX lookup (dnspython); no SMTP probing", "domains": out}
    SNAPSHOT.write_text(json.dumps(snap, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {SNAPSHOT.name}: {sum(1 for r in out.values() if r['status'] == 'domain_valid')}/{len(out)} domains accept mail")
    return snap


def ensure_seeded():
    """Seed an empty database, and re-seed one whose dataset is out of date (for example a persistent
    Postgres database after new founders were added to the CSVs). Seeding upserts by id and never
    touches candidates or outreach, so this is safe on every start."""
    create_schema()
    db = SessionLocal()
    try:
        counts = (db.query(Startup).count(), db.query(Founder).count())
    finally:
        db.close()
    if counts != (len(load_csv("startups.csv")), len(load_csv("founders.csv"))):
        seed()


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Seed the FounderConnect database from data/*.csv")
    ap.add_argument("--reset", action="store_true", help="drop all tables first (deletes candidates and outreach!)")
    ap.add_argument("--no-dns", action="store_true", help="skip MX lookups (offline mode)")
    ap.add_argument("--snapshot", action="store_true",
                    help="run live MX lookups and refresh data/email_checks.json, then seed from it")
    a = ap.parse_args()
    if a.snapshot:
        write_snapshot()
    seed(reset=a.reset, dns_checks=not a.no_dns)
