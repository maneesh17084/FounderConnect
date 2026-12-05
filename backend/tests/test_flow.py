"""End-to-end: upload CV -> confirm profile -> preferences -> ranked matches ->
founder profile -> save -> generate email -> edit -> blocked real send ->
test send -> tracker -> dashboard -> local inbox."""
import time

from app.services.email_writer import validate_email

from .conftest import SAMPLES


def _profile(client):
    pdf = (SAMPLES / "sample_resume_aarav.pdf").read_bytes()
    r = client.post("/api/profile/upload", files={"file": ("cv.pdf", pdf, "application/pdf")})
    assert r.status_code == 200, r.text
    parsed = r.json()
    parsed.pop("_meta")
    r = client.post("/api/profile", json=parsed)
    assert r.status_code == 200, r.text
    cid = r.json()["id"]
    r = client.put(f"/api/profile/{cid}/preferences", json={
        "preferred_role": "Full-Stack Developer", "industries": ["AI / ML", "Developer Tools"],
        "locations": ["Anywhere in India"], "work_mode": "Hybrid", "stages": [], "goal": "internship"})
    assert r.status_code == 200
    return cid


def test_upload_validation(client):
    assert client.post("/api/profile/upload", files={"file": ("x.png", b"\x89PNG", "image/png")}).status_code == 400
    big = b"%PDF" + b"0" * (5 * 1024 * 1024 + 10)
    assert client.post("/api/profile/upload", files={"file": ("x.pdf", big, "application/pdf")}).status_code == 413


def test_seeded_data(client):
    s = client.get("/api/system/status").json()
    assert s["data"] == {"startups": 22, "founders": 52}
    founders = client.get("/api/founders").json()
    assert all(f["source_url"].startswith("https://") for f in founders)


def test_full_flow(client):
    cid = _profile(client)

    m = client.get(f"/api/matches/{cid}").json()
    assert m["total"] == 52
    top = m["results"][0]
    assert top["match_score"] >= m["results"][-1]["match_score"]
    assert top["founder"]["startup"]["industry"] in ("AI / ML", "Developer Tools")
    assert top["reasons"]
    # Common ground: candidate studied at IIT Delhi, as did Meesho's founders.
    meesho = next(r for r in m["results"] if r["founder"]["startup"]["name"] == "Meesho")
    assert any("IIT Delhi" in c for c in meesho["common_ground"])

    # Filters
    assert all(r["founder"]["startup"]["industry"] == "FinTech"
               for r in client.get(f"/api/matches/{cid}?industry=FinTech").json()["results"])
    assert all(r["match_score"] >= 60 for r in client.get(f"/api/matches/{cid}?min_score=60").json()["results"])

    # Changing preferences changes ranking
    client.put(f"/api/profile/{cid}/preferences", json={
        "preferred_role": "Embedded Engineer", "industries": ["SpaceTech"], "locations": [], "work_mode": "On-site",
        "stages": [], "goal": "internship"})
    space_top = client.get(f"/api/matches/{cid}").json()["results"][0]
    assert space_top["founder"]["startup"]["industry"] == "SpaceTech"
    client.put(f"/api/profile/{cid}/preferences", json={
        "preferred_role": "Full-Stack Developer", "industries": ["AI / ML", "Developer Tools"],
        "locations": [], "work_mode": "Hybrid", "stages": [], "goal": "internship"})

    fid = top["founder_id"]
    prof = client.get(f"/api/founders/{fid}?candidate_id={cid}").json()
    assert prof["match"]["founder_id"] == fid and prof["rank"] == 1
    assert prof["contact"]["status"] in ("domain_valid", "unchecked")

    saved = client.post("/api/saved", json={"candidate_id": cid, "founder_id": fid}).json()
    assert saved["saved"] is True and saved["status"] == "saved"

    gen = client.post("/api/emails/generate", json={"candidate_id": cid, "founder_id": fid, "tone": "professional"})
    assert gen.status_code == 200, gen.text
    g = gen.json()
    assert g["status"] == "draft" and g["generated_by"] == "template"
    first = prof["name"].split()[0]
    assert g["body"].startswith(f"Hi {first},")
    assert 50 <= len(g["body"].split()) <= 180, g["body"]
    assert not g["warnings"], g["warnings"]

    oid = g["id"]
    edited = client.put(f"/api/emails/{oid}", json={"subject": g["subject"], "body": g["body"] + "\n\nP.S. edited"})
    assert edited.json()["body"].endswith("P.S. edited")

    # Status cannot be faked
    assert client.patch(f"/api/outreach/{oid}/status", json={"status": "test_sent"}).status_code == 400
    # Backend refuses any recipient other than TEST_RECIPIENT
    blocked = client.post(f"/api/emails/{oid}/test-send", json={"recipient": "founder@sarvam.ai"})
    assert blocked.status_code == 403
    assert client.get(f"/api/emails/{oid}").json()["status"] == "draft"

    sent = client.post(f"/api/emails/{oid}/test-send", json={})
    assert sent.status_code == 200, sent.text
    assert sent.json()["status"] == "test_sent" and sent.json()["delivered_to"] == "me@test.local"

    # The local SMTP catcher received it
    for _ in range(20):
        inbox = client.get("/api/dev/inbox").json()
        if inbox:
            break
        time.sleep(0.1)
    assert inbox and inbox[0]["to"] == "me@test.local" and inbox[0]["subject"].startswith("[TEST]")
    assert "P.S. edited" in inbox[0]["body"]

    r = client.patch(f"/api/outreach/{oid}/status", json={"status": "replied", "note": "Replied asking for CV"})
    assert r.json()["status"] == "replied"
    kinds = [e["kind"] for e in r.json()["events"]]
    assert kinds[:2] == ["saved", "draft_created"] and "test_sent" in kinds and "send_blocked" in kinds

    tracker = client.get(f"/api/outreach/{cid}").json()
    assert len(tracker) == 1 and tracker[0]["status"] == "replied"

    d = client.get(f"/api/dashboard/{cid}").json()
    assert d["sent"] == 1 and d["replied"] == 1 and d["reply_rate"] == 100 and d["saved"] == 1
    assert d["top_matches"][0]["founder_id"] == fid


def test_template_emails_valid_for_every_founder(client):
    """Every founder in the DB must yield a template email that passes our own validator."""
    from app.services.email_writer import build_facts, template_email

    cid = _profile(client)
    m = client.get(f"/api/matches/{cid}").json()["results"]
    cand = client.get(f"/api/profile/{cid}").json()
    for r in m:
        for tone in ("professional", "friendly", "concise"):
            facts = build_facts(cand, r["founder"], r, "internship", "Full-Stack Developer")
            draft = template_email(facts, tone)
            assert validate_email(draft, facts) == [], (r["founder"]["name"], tone, draft["body"])


def test_manual_profile_without_resume(client):
    r = client.post("/api/profile", json={"name": "Manual User", "skills": ["golang", "kafka"],
                                          "education": [{"degree": "B.E.", "institution": "PES University"}]})
    cid = r.json()["id"]
    assert r.json()["skills"] == ["Go", "Kafka"]
    client.put(f"/api/profile/{cid}/preferences", json={"preferred_role": "Backend Engineer"})
    res = client.get(f"/api/matches/{cid}").json()["results"]
    rap = next(x for x in res if x["founder"]["name"] == "SR Rishikesh")
    assert any("PES University" in c for c in rap["common_ground"])
    # generating with no projects/interests still works
    g = client.post("/api/emails/generate", json={"candidate_id": cid, "founder_id": res[0]["founder_id"], "tone": "concise"})
    assert g.status_code == 200 and g.json()["body"].startswith("Hi ")
