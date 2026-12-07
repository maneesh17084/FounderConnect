from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, Column, DateTime, ForeignKey, Integer, LargeBinary, String, Text, UniqueConstraint
from sqlalchemy.orm import deferred, relationship

from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Candidate(Base):
    __tablename__ = "candidates"
    # Never reuse the id of a deleted profile (SQLite otherwise hands out max(id)+1 again).
    # PostgreSQL sequences never reuse ids anyway.
    __table_args__ = {"sqlite_autoincrement": True}
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    email = Column(String, default="")
    phone = Column(String, default="")
    location = Column(String, default="")
    headline = Column(String, default="")
    education = Column(JSON, default=list)      # [{"degree":..,"institution":..,"year":..}]
    experience = Column(JSON, default=list)     # [{"title":..,"company":..,"duration":..,"summary":..}]
    projects = Column(JSON, default=list)       # [{"name":..,"description":..}]
    skills = Column(JSON, default=list)         # ["Python", ...]
    interests = Column(JSON, default=list)      # ["AI", ...]
    links = Column(JSON, default=list)          # ["https://github.com/..."]
    summary = Column(Text, default="")          # free-text "about me" answer
    hometown = Column(String, default="")       # where they grew up (personal common ground)
    high_school = Column(String, default="")
    activities = Column(JSON, default=list)     # what they spend real time on outside work
    session_hash = Column(String(64), default="", index=True)  # sha256 of the anonymous session token
    # The CV file itself, kept only so it can be attached to test emails. Stored in the
    # database (works on Vercel/Postgres, no file storage needed), deferred so the
    # bytes are loaded only when an email is actually sent or the file downloaded.
    resume_filename = Column(String, default="")
    resume_mime = Column(String, default="")
    resume_size = Column(Integer, default=0)
    resume_uploaded_at = Column(DateTime(timezone=True))
    resume_data = deferred(Column(LargeBinary))
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    preference = relationship("Preference", back_populates="candidate", uselist=False, cascade="all, delete-orphan")


class Preference(Base):
    __tablename__ = "preferences"
    id = Column(Integer, primary_key=True)
    candidate_id = Column(Integer, ForeignKey("candidates.id", ondelete="CASCADE"), unique=True, nullable=False)
    preferred_role = Column(String, default="")
    industries = Column(JSON, default=list)
    locations = Column(JSON, default=list)       # [] or ["Anywhere in India"] means no restriction
    work_mode = Column(String, default="Any")
    stages = Column(JSON, default=list)          # ["Early-stage","Growth","Late-stage"]; [] = any
    goal = Column(String, default="internship")  # internship | full-time | advice
    candidate = relationship("Candidate", back_populates="preference")


class Startup(Base):
    __tablename__ = "startups"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False, unique=True)
    industry = Column(String)
    stage = Column(String)
    location = Column(String)
    website = Column(String)
    domain = Column(String)
    founded = Column(Integer)
    description = Column(Text)
    tags = Column(JSON, default=list)
    skills = Column(JSON, default=list)     # inferred from product domain, labelled as such in UI
    roles = Column(JSON, default=list)      # inferred
    selection_reason = Column(Text)
    email_hook = Column(Text, default="")   # short factual phrase used to open emails
    source_url = Column(String)
    founders = relationship("Founder", back_populates="startup")


class Founder(Base):
    __tablename__ = "founders"
    id = Column(Integer, primary_key=True)
    startup_id = Column(Integer, ForeignKey("startups.id"), nullable=False)
    name = Column(String, nullable=False)
    role = Column(String)
    background = Column(Text)
    education = Column(String, default="")
    previous_companies = Column(JSON, default=list)
    source_url = Column(String)
    startup = relationship("Startup", back_populates="founders")
    contact = relationship("Contact", back_populates="founder", uselist=False, cascade="all, delete-orphan")


class Contact(Base):
    """Result of the founder email-finding pipeline. Never used as a send target."""
    __tablename__ = "contacts"
    id = Column(Integer, primary_key=True)
    founder_id = Column(Integer, ForeignKey("founders.id", ondelete="CASCADE"), unique=True)
    best_guess = Column(String, default="")
    candidates = Column(JSON, default=list)
    email_source = Column(String, default="pattern")   # pattern | published | provider
    domain = Column(String, default="")
    mx_hosts = Column(JSON, default=list)
    status = Column(String, default="unchecked")        # see services/email_finder.py STATUSES
    notes = Column(Text, default="")
    checked_at = Column(DateTime(timezone=True))
    founder = relationship("Founder", back_populates="contact")


class Outreach(Base):
    """One row per (candidate, founder): the pipeline record for that person."""
    __tablename__ = "outreach"
    __table_args__ = (UniqueConstraint("candidate_id", "founder_id", name="uq_candidate_founder"),)
    id = Column(Integer, primary_key=True)
    candidate_id = Column(Integer, ForeignKey("candidates.id", ondelete="CASCADE"), nullable=False)
    founder_id = Column(Integer, ForeignKey("founders.id"), nullable=False)
    status = Column(String, default="saved")   # saved|draft|test_sent|follow_up|replied|meeting|no_response|closed
    saved = Column(Boolean, default=True)
    match_score = Column(Integer, default=0)
    subject = Column(String, default="")
    body = Column(Text, default="")
    tone = Column(String, default="professional")
    generated_by = Column(String, default="")  # "ollama:<model>" | "template"
    personalization = Column(JSON, default=list)
    notes = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    sent_at = Column(DateTime(timezone=True))
    replied_at = Column(DateTime(timezone=True))   # first time marked Replied (for analytics)
    meeting_at = Column(DateTime(timezone=True))   # first time marked Meeting booked
    founder = relationship("Founder")
    events = relationship("OutreachEvent", back_populates="outreach", cascade="all, delete-orphan",
                          order_by="OutreachEvent.created_at")
    messages = relationship("OutreachMessage", back_populates="outreach", cascade="all, delete-orphan",
                            order_by="OutreachMessage.created_at")


class OutreachMessage(Base):
    """Later emails in the same thread: a follow-up after no reply, a thank-you after a chat."""
    __tablename__ = "outreach_messages"
    __table_args__ = (UniqueConstraint("outreach_id", "kind", name="uq_outreach_kind"),)
    id = Column(Integer, primary_key=True)
    outreach_id = Column(Integer, ForeignKey("outreach.id", ondelete="CASCADE"), nullable=False)
    kind = Column(String, nullable=False)      # follow_up | thank_you
    subject = Column(String, default="")
    body = Column(Text, default="")
    tone = Column(String, default="professional")
    generated_by = Column(String, default="template")
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    sent_at = Column(DateTime(timezone=True))
    outreach = relationship("Outreach", back_populates="messages")


class OutreachEvent(Base):
    __tablename__ = "outreach_events"
    id = Column(Integer, primary_key=True)
    outreach_id = Column(Integer, ForeignKey("outreach.id", ondelete="CASCADE"), nullable=False)
    kind = Column(String)        # saved|draft_created|draft_edited|test_sent|send_failed|status_changed|note
    detail = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)
    outreach = relationship("Outreach", back_populates="events")
