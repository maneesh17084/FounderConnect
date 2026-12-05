from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator


class EducationItem(BaseModel):
    degree: str = ""
    institution: str = ""
    year: str = ""


class ExperienceItem(BaseModel):
    title: str = ""
    company: str = ""
    duration: str = ""
    summary: str = ""


class ProjectItem(BaseModel):
    name: str = ""
    description: str = ""


class CandidateIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = ""
    phone: str = ""
    location: str = ""
    headline: str = Field("", max_length=200)
    education: list[EducationItem] = []
    experience: list[ExperienceItem] = []
    projects: list[ProjectItem] = []
    skills: list[str] = []
    interests: list[str] = []
    links: list[str] = []
    summary: str = Field("", max_length=2000)
    hometown: str = Field("", max_length=120)
    high_school: str = Field("", max_length=160)
    activities: list[str] = []

    @field_validator("skills", "interests", "links", "activities")
    @classmethod
    def _trim(cls, v):
        return [s.strip()[:80] for s in v if s and s.strip()][:40]


class PreferencesIn(BaseModel):
    preferred_role: str = ""
    industries: list[str] = []
    locations: list[str] = []
    work_mode: str = "Any"
    stages: list[str] = []
    goal: Literal["internship", "full-time", "advice"] = "internship"


class SaveFounderIn(BaseModel):
    candidate_id: int
    founder_id: int


class GenerateEmailIn(BaseModel):
    candidate_id: int
    founder_id: int
    tone: Literal["professional", "friendly", "concise"] = "professional"


class UpdateDraftIn(BaseModel):
    subject: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=5000)
    tone: str | None = None


class TestSendIn(BaseModel):
    recipient: EmailStr | None = None
    attach_resume: bool = True   # attach the candidate's stored CV, if there is one


OutreachStatus = Literal["saved", "draft", "test_sent", "follow_up", "replied", "meeting", "no_response", "closed"]


class StatusIn(BaseModel):
    status: OutreachStatus
    note: str = Field("", max_length=1000)


MessageKind = Literal["follow_up", "thank_you"]


class BatchGenerateIn(BaseModel):
    candidate_id: int
    founder_ids: list[int] = Field(min_length=1, max_length=10)
    tone: Literal["professional", "friendly", "concise"] = "professional"
    overwrite: bool = False   # keep drafts the user already has unless asked


class MessageGenerateIn(BaseModel):
    kind: MessageKind
    tone: Literal["professional", "friendly", "concise"] = "professional"


class MessageUpdateIn(BaseModel):
    subject: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=5000)
