import pytest

from app.services import email_sender
from app.services.email_finder import candidate_emails, name_parts
from app.services.email_writer import JOB_CLAIM_RE, PLACEHOLDER_RE
from app.services.matching import institutes, role_family, score_skills
from app.services.resume_parser import ResumeError, extract_text, parse_resume_text
from app.services.skills import extract_skills, normalize_skills

from .conftest import SAMPLES


def test_skill_matching_counts_exact_and_related():
    score, exact, related = score_skills(["Python", "React", "SQL"], ["Python", "React", "Docker"])
    assert exact == ["Python", "React"]
    assert score == 66.7
    score2, _, rel2 = score_skills(["React"], ["React Native", "Kotlin"])
    assert rel2 == ["React → React Native"] and score2 == 25.0


def test_skill_extraction_avoids_false_positives():
    found = extract_skills("Spring 2024 semester. Built with React.js, Node and PostgreSQL. JavaScript, C++")
    assert {"React", "Node.js", "PostgreSQL", "JavaScript", "C++"} <= set(found)
    assert "Spring Boot" not in found and "Java" not in found
    assert normalize_skills(["reactjs", "React", "postgres"]) == ["React", "PostgreSQL"]


def test_role_family_word_boundaries():
    assert role_family("Software Development Engineer") == {"fullstack"}  # 'pm' inside 'development' must not match
    assert "ml" in role_family("ML Engineer") and "data" in role_family("Data Scientist")


def test_institutes():
    assert institutes("B.Tech, Indian Institute of Technology Delhi") >= {"IIT Delhi", "IIT"}
    assert institutes("BITS Pilani, Goa campus") == {"BITS Pilani"}


@pytest.mark.parametrize("fname", ["sample_resume_aarav.pdf", "sample_resume_aarav.docx"])
def test_parse_sample_resume(fname):
    p = parse_resume_text(extract_text(fname, (SAMPLES / fname).read_bytes()), use_llm=False)
    assert p["name"] == "Aarav Sharma"
    assert p["email"] == "aarav.sharma.demo@example.com"
    assert p["education"][0]["institution"] == "IIT Delhi"
    assert p["education"][0]["degree"].startswith("B.Tech")
    assert {"Python", "React", "FastAPI", "PyTorch"} <= set(p["skills"])
    assert p["experience"][0] == {"title": "Software Development Intern", "company": "Fintrail Labs",
                                  "duration": "May 2025 - Jul 2025",
                                  "summary": p["experience"][0]["summary"]}
    assert [x["name"] for x in p["projects"]] == ["Indic Voice Translator", "Resume Matcher"]
    assert "EdTech" not in p["interests"]


def test_reject_bad_files():
    with pytest.raises(ResumeError):
        extract_text("cv.pdf", b"not a pdf at all")
    with pytest.raises(ResumeError):
        extract_text("cv.exe", b"MZ....")


def test_email_patterns():
    assert name_parts("SR Rishikesh") == ("rishikesh", "sr")
    emails = [c["email"] for c in candidate_emails("Kunal Shah", "cred.club")]
    assert emails[:3] == ["kunal@cred.club", "kunal.shah@cred.club", "kunalshah@cred.club"]
    assert [c["email"] for c in candidate_emails("Moin", "x.in")] == ["moin@x.in"]


def test_sender_refuses_other_recipients():
    with pytest.raises(email_sender.SendBlocked):
        email_sender.send_test_email("Hi", "Body", recipient="founder@somestartup.com")


def test_validators():
    assert PLACEHOLDER_RE.search("Hi [Founder Name],")
    assert not PLACEHOLDER_RE.search("Hi Vivek,")
    assert JOB_CLAIM_RE.search("I saw your job opening on LinkedIn")


def test_rate_limiter():
    import pytest
    from fastapi import HTTPException

    from app.ratelimit import check

    for _ in range(3):
        check("unit", "1.2.3.4", 3, 60)
    with pytest.raises(HTTPException) as e:
        check("unit", "1.2.3.4", 3, 60)
    assert e.value.status_code == 429
    check("unit", "5.6.7.8", 3, 60)  # other clients are unaffected


def test_mx_snapshot_is_used(tmp_path):
    import json

    from app.services import email_finder

    snap = tmp_path / "snap.json"
    snap.write_text(json.dumps({"domains": {"example-startup.in": {
        "status": "domain_valid", "mx_hosts": ["aspmx.l.google.com"], "checked_at": "2026-12-01T10:00:00+00:00"}}}))
    assert email_finder.load_snapshot(snap) == 1
    r = email_finder.find_email("Asha Rao", "example-startup.in", dns_checks=True)
    assert r["status"] == "domain_valid" and r["checked_at"].isoformat().startswith("2026-12-01")
    email_finder.forget_domain("example-startup.in")
