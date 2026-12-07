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


# ---- experience layouts seen in real CVs (fictional companies) ----
def _exp(body: str):
    return parse_resume_text("Jane Doe\njane@example.com\nEXPERIENCE\n" + body + "\nSKILLS\nPython", use_llm=False)["experience"]


def test_experience_title_then_date_then_company_with_odd_bullets():
    roles = _exp(
        "Full Stack Engineer\nJun 2025 – Present\nNorthwind Analytics, Dallas, TX\n"
        "≡ Integrated LLM API capabilities into developer tooling with prompt templates and human\n"
        "review gates for AI-generated output.\n"
        "≡ Built React dashboards used by 40 analysts\n"
        "Software Engineer\nMay 2021 – Jun 2023\nContoso Systems — Hyderabad, India\n"
        "• Designed REST APIs in Java and Spring Boot\n• Migrated batch jobs to AWS Lambda, cutting cost by 30%.")
    assert [(r["title"], r["company"], r["duration"]) for r in roles] == [
        ("Full Stack Engineer", "Northwind Analytics", "Jun 2025 - Present"),
        ("Software Engineer", "Contoso Systems", "May 2021 - Jun 2023")]
    assert "review gates for AI-generated output" in roles[0]["summary"]
    assert "dashboards" in roles[0]["summary"] and "Lambda" in roles[1]["summary"]


def test_experience_company_first_and_one_liners():
    roles = _exp(
        "Contoso Systems                Hyderabad\nSoftware Engineer    May 2021 - Jun 2023\n"
        "- Designed REST APIs\n"
        "SDE Intern at Fabrikam Pay (Jan 2020 – Jun 2020)\n"
        "Data Analyst | Tailspin Retail | 2018 – 2019\n"
        "Research Intern, Woodgrove Lab, 2017")
    assert [(r["title"], r["company"]) for r in roles] == [
        ("Software Engineer", "Contoso Systems"), ("SDE Intern", "Fabrikam Pay"),
        ("Data Analyst", "Tailspin Retail"), ("Research Intern", "Woodgrove Lab")]
    assert roles[1]["duration"] == "Jan 2020 - Jun 2020"


def test_experience_lone_bullet_glyphs_and_paragraphs():
    roles = _exp("Backend Developer\nAdatum Corp\n2022 – 2024\n•\nOwned the payments service end to end\n"
                 "\nWrote the on-call runbook.\n"
                 "ML Engineer – Litware AI   Mar 2024 – Present\n"
                 "Trained ranking models and shipped them behind feature flags for gradual rollout.")
    assert [(r["title"], r["company"], r["duration"]) for r in roles] == [
        ("Backend Developer", "Adatum Corp", "2022 - 2024"), ("ML Engineer", "Litware AI", "Mar 2024 - Present")]
    assert "runbook" in roles[0]["summary"] and "feature flags" in roles[1]["summary"]


def test_experience_from_pdf_with_right_aligned_dates_and_symbol_bullets():
    """Real PDF extraction: dates in a right column, Symbol-font bullets, a wrapped bullet, '·' separators."""
    import pymupdf

    doc = pymupdf.open()
    pg = doc.new_page()
    rows = [(50, 60, "Jane Doe", "hebo"), (50, 80, "jane@example.com · Dallas, TX", "helv"),
            (50, 110, "PROFESSIONAL EXPERIENCE", "hebo"),
            (50, 128, "Full Stack Engineer", "hebo"), (450, 128, "Jun 2025 – Present", "helv"),
            (50, 142, "Northwind Analytics, Dallas, TX", "heit"),
            (58, 156, chr(183), "symb"), (70, 156, "Integrated LLM API capabilities into developer tooling with prompt templates and human", "helv"),
            (70, 169, "review gates for AI-generated output.", "helv"),
            (58, 182, chr(183), "symb"), (70, 182, "Built React dashboards used by 40 analysts", "helv"),
            (50, 204, "Software Engineer", "hebo"), (450, 204, "May 2021 – Jun 2023", "helv"),
            (50, 218, "Contoso Systems", "heit"), (58, 232, chr(183), "symb"), (70, 232, "Designed REST APIs in Java", "helv"),
            (50, 260, "SKILLS", "hebo"), (50, 276, "Python, React, Java", "helv")]
    for x, y, s, font in rows:
        pg.insert_text((x, y), s, fontsize=10, fontname=font)
    roles = parse_resume_text(extract_text("cv.pdf", doc.tobytes()), use_llm=False)["experience"]
    assert [(r["title"], r["company"], r["duration"]) for r in roles] == [
        ("Full Stack Engineer", "Northwind Analytics", "Jun 2025 - Present"),
        ("Software Engineer", "Contoso Systems", "May 2021 - Jun 2023")]
    assert roles[0]["summary"].startswith("Integrated LLM") and "review gates" in roles[0]["summary"]


def _proj(body: str):
    return parse_resume_text("Jane Doe\njane@example.com\nPROJECTS\n" + body + "\nSKILLS\nPython", use_llm=False)["projects"]


def test_projects_common_layouts():
    ps = _proj(
        "AI-Assisted Document Analyzer | Python, LangChain, FastAPI | Jan 2025 – Mar 2025\n"
        "≡ Built a retrieval pipeline over 10k PDFs with citations for every\n"
        "answer.\n"
        "≡ Added human review for low-confidence\n"
        "extractions\n"
        "Expense Tracker (GitHub)\n"
        "Jun 2024\n"
        "Tech stack: React, Node.js, PostgreSQL\n"
        "github.com/janedoe/expense-tracker\n"
        "• Tracks shared expenses and settles balances with UPI deep links.\n"
        "Weather Bot – Telegram bot that sends daily forecasts\n"
        "Portfolio Site\n"
        "React, Tailwind CSS\n"
        "Personal site with a blog and case studies, deployed on Vercel.")
    assert [p["name"] for p in ps] == ["AI-Assisted Document Analyzer", "Expense Tracker", "Weather Bot", "Portfolio Site"]
    assert "citations for every answer" in ps[0]["description"]
    assert "low-confidence extractions" in ps[0]["description"]
    assert ps[0]["description"].endswith("Built with Python, LangChain, FastAPI.")
    assert "UPI deep links" in ps[1]["description"] and "React, Node.js, PostgreSQL" in ps[1]["description"]
    assert ps[2]["description"] == "Telegram bot that sends daily forecasts"
    assert ps[3]["description"].startswith("Personal site") and "Tailwind" in ps[3]["description"]


def test_role_article_in_email_ask():
    from app.services.email_writer import _ask_phrase
    assert "as an ML Engineer intern" in _ask_phrase("internship", "ML Engineer", "Acme")
    assert "as an AI Engineer intern" in _ask_phrase("internship", "AI Engineer", "Acme")
    assert "in a Backend Engineer role" in _ask_phrase("full-time", "Backend Engineer", "Acme")
    assert "as a UX Designer intern" in _ask_phrase("internship", "UX Designer", "Acme")


def test_ensure_seeded_tops_up_an_outdated_database(client):
    """A database seeded from an older, smaller CSV picks up new founders on the next start."""
    from app.database import SessionLocal
    from app.models import Contact, Founder
    from app.seed import ensure_seeded, load_csv

    db = SessionLocal()
    last = db.get(Founder, max(int(r["id"]) for r in load_csv("founders.csv")))
    db.query(Contact).filter_by(founder_id=last.id).delete()
    db.delete(last)
    db.commit()
    before = db.query(Founder).count()
    db.close()
    ensure_seeded()
    db = SessionLocal()
    assert db.query(Founder).count() == before + 1 == len(load_csv("founders.csv"))
    db.close()


def test_dev_inbox_start_survives_port_taken_during_startup(monkeypatch):
    """Two servers starting together can both see port 1025 free; the loser must not crash the API."""
    import socket
    from app import config
    from app.services import dev_inbox
    with socket.socket() as busy:
        busy.bind(("127.0.0.1", 0))
        busy.listen()
        monkeypatch.setattr(config, "SMTP_MODE", "smtp")
        monkeypatch.setattr(config, "SMTP_PORT", busy.getsockname()[1])
        monkeypatch.setattr(dev_inbox, "should_run", lambda: True)
        monkeypatch.setattr(dev_inbox, "_port_in_use", lambda host, port: False)  # the race: check passed
        monkeypatch.setattr(dev_inbox, "_controller", None)
        assert dev_inbox.start().startswith("external server already on port")
        assert dev_inbox._controller is None
