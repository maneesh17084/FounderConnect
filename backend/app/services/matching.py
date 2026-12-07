"""Hybrid, explainable founder ranking.

Each founder gets component scores (0-100, or None when there is no evidence):

  skills       35%  overlap between candidate skills and the startup's (inferred) skill needs
  common       15%  what the candidate and founder actually share: college, past company, city, domain interests
  semantic     15%  text similarity of candidate profile vs startup + founder text
  industry     15%  preferred industries
  role         10%  preferred role vs roles the startup hires for
  location      5%  preferred city
  stage         5%  preferred company stage

Missing components are excluded and the remaining weights re-normalised, and
we report an `evidence` percentage so a score built on little data is visible.
"""
import re

from .skills import RELATED, normalize_skills
from .textsim import similarity_scores

WEIGHTS = {"skills": 0.35, "common": 0.15, "semantic": 0.15, "industry": 0.15, "role": 0.10,
           "location": 0.05, "stage": 0.05}

ROLE_FAMILIES = {
    "fullstack": ["full-stack", "full stack", "fullstack", "software engineer", "software developer", "software development", "sde", "swe", "web developer"],
    "backend": ["backend", "back-end", "back end", "sre", "devops", "platform", "infrastructure"],
    "frontend": ["frontend", "front-end", "front end", "ui engineer"],
    "mobile": ["mobile", "android", "ios"],
    "ml": ["ml", "machine learning", "ai engineer", "research engineer", "deep learning", "nlp", "llm"],
    "data": ["data scientist", "data analyst", "data engineer", "analytics", "product analyst", "business analyst"],
    "embedded": ["embedded", "avionics", "firmware", "hardware", "propulsion", "electrical", "mechanical"],
    "product": ["product manager", "product", "pm", "apm"],
    "design": ["designer", "design", "ux", "ui/ux"],
    "devrel": ["developer advocate", "devrel", "solutions engineer"],
    "qa": ["sdet", "qa", "test"],
}
ADJACENT = {
    "fullstack": {"backend", "frontend"}, "backend": {"fullstack", "devrel"}, "frontend": {"fullstack", "design"},
    "ml": {"data"}, "data": {"ml"}, "mobile": {"frontend"}, "product": {"design", "data"}, "qa": {"backend"},
    "devrel": {"fullstack", "backend"}, "design": {"frontend", "product"}, "embedded": set(),
}

RELATED_INDUSTRIES = {
    "SaaS": {"Developer Tools", "AI / ML"}, "Developer Tools": {"SaaS", "AI / ML"},
    "AI / ML": {"SaaS", "Developer Tools"}, "E-commerce": {"Consumer Services", "Mobility", "Logistics"},
    "Consumer Services": {"E-commerce"}, "Mobility": {"E-commerce", "ClimateTech", "Logistics"},
    "Logistics": {"E-commerce", "Mobility"},
    "ClimateTech": {"Mobility", "SpaceTech"}, "SpaceTech": {"ClimateTech"},
    "FinTech": {"SaaS"}, "HealthTech": {"AI / ML"}, "EdTech": {"AI / ML"},
}

INSTITUTE_ALIASES = [
    (r"\biit\s*bombay|indian institute of technology,?\s*bombay", "IIT Bombay"),
    (r"\biit\s*delhi|indian institute of technology,?\s*delhi", "IIT Delhi"),
    (r"\biit\s*madras|indian institute of technology,?\s*madras", "IIT Madras"),
    (r"\biit\s*kharagpur|indian institute of technology,?\s*kharagpur", "IIT Kharagpur"),
    (r"\biit\s*kanpur|indian institute of technology,?\s*kanpur", "IIT Kanpur"),
    (r"\biit\s*roorkee|indian institute of technology,?\s*roorkee", "IIT Roorkee"),
    (r"\bbits\b|birla institute of technology and science", "BITS Pilani"),
    (r"\bpes\s*(university|institute)|\bpesu\b", "PES University"),
    (r"stanford", "Stanford University"),
]


def institutes(text: str) -> set[str]:
    t = (text or "").lower()
    found = {name for pat, name in INSTITUTE_ALIASES if re.search(pat, t)}
    if re.search(r"\biit\b|indian institute of technology", t):
        found.add("IIT")
    return found


def role_family(text: str) -> set[str]:
    t = (text or "").lower()
    return {fam for fam, kws in ROLE_FAMILIES.items()
            if any(re.search(r"(?<![a-z])" + re.escape(k) + r"(?![a-z])", t) for k in kws)}


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def candidate_text(c: dict) -> str:
    parts = [c.get("headline", ""), c.get("summary", "")]
    parts += c.get("skills", []) + c.get("interests", []) + c.get("activities", [])
    parts += [f'{p.get("name", "")} {p.get("description", "")}' for p in c.get("projects", [])]
    parts += [f'{e.get("title", "")} {e.get("company", "")} {e.get("summary", "")}' for e in c.get("experience", [])]
    return " ".join(str(p) for p in parts)


def founder_doc(f: dict) -> str:
    s = f["startup"]
    return " ".join([s["description"], (" ".join(s["tags"]) + " ") * 2, " ".join(s["skills"]), s["industry"], f["background"]])


def score_skills(cand_skills: list[str], startup_skills: list[str]):
    if not cand_skills or not startup_skills:
        return None, [], []
    cs = {s.lower(): s for s in normalize_skills(cand_skills)}
    exact = [s for s in startup_skills if s.lower() in cs]
    related = []
    for s in startup_skills:
        if s in exact:
            continue
        rel = RELATED.get(s, set())
        hit = next((cs[r.lower()] for r in rel if r.lower() in cs), None)
        if hit:
            related.append(f"{hit} → {s}")
    # A startup lists ~6-8 skills; matching 4 strong ones is a full score.
    denom = min(len(startup_skills), 4)
    value = min(100.0, (len(exact) + 0.5 * len(related)) / denom * 100)
    return round(value, 1), exact, related


def score_common(c: dict, f: dict):
    """What the candidate genuinely shares with this founder/startup."""
    reasons, email, points, strong = [], [], 0, 0
    cand_edu_text = " ".join(f'{e.get("institution", "")} {e.get("degree", "")}' for e in c.get("education", []))
    c_inst = institutes(cand_edu_text)
    f_inst = institutes(f.get("education", ""))
    shared = sorted((c_inst & f_inst) - ({"IIT"} if len(c_inst & f_inst) > 1 else set()))
    if shared:
        inst = shared[0]
        if "incubated" in (f.get("education") or "").lower():
            reasons.append(f"{f['startup']['name']} was incubated at {inst}, your institute")
            email.append(f"as someone from {inst}, where {f['startup']['name']} was incubated, I've followed your journey closely")
        elif inst == "IIT":
            reasons.append(f"You are both IIT alumni ({f['name'].split()[0]}: {f['education']})")
            email.append("as a fellow IIT student, your path from campus to company really resonates with me")
        else:
            reasons.append(f"You both studied at {inst}")
            email.append(f"as a fellow {inst} student, I was especially keen to reach out to you")
        points += 60
        strong += 1
    cand_companies = {_norm(e.get("company", "")): e.get("company", "") for e in c.get("experience", []) if e.get("company")}
    for pc in f.get("previous_companies", []):
        if _norm(pc) and _norm(pc) in cand_companies:
            reasons.append(f"You both worked at {pc}")
            email.append(f"we have {pc} in common, which made me want to write to you directly")
            points += 50
            strong += 1
    if _norm(f["startup"]["name"]) in cand_companies:
        reasons.append(f"You have worked at {f['startup']['name']} before")
        points += 30
        strong += 1
    # Personal background (Mapped-style): only counted when the founder's sourced record
    # actually mentions it. The current sources never state hometowns or schools, so these
    # mostly fall through to the startup-city check below; nothing is guessed.
    f_text = f"{f.get('background', '')} {f.get('education', '')}".lower()
    school = (c.get("high_school") or "").strip()
    if school and len(school) > 3 and school.lower() in f_text:
        reasons.append(f"You both went to {school}")
        email.append(f"we both went to {school}, which made me want to write to you directly")
        points += 50
        strong += 1
    home = (c.get("hometown") or "").strip()
    if home and re.search(r"(?<![a-z])" + re.escape(home.lower()) + r"(?![a-z])", f_text):
        reasons.append(f"{f['name'].split()[0]}'s background mentions {home}, where you grew up")
        email.append(f"I grew up in {home} too")
        points += 30
        strong += 1
    city = (c.get("location") or "").lower()
    if city and city in f["startup"]["location"].lower():
        reasons.append(f"Same city: {c['location']}")
        email.append(f"I'm also based in {c['location']}")
        points += 20
    elif home and home.lower() in f["startup"]["location"].lower():
        reasons.append(f"{f['startup']['name']} is based in {home}, where you grew up")
        email.append(f"I grew up in {home}, so it's great to see {f['startup']['name']} building there")
        points += 15
    interests = " ".join(c.get("interests", []) + c.get("activities", [])).lower()
    tag_hits = [t for t in f["startup"]["tags"] if t.lower() in interests or
                any(w in interests for w in t.lower().split() if len(w) > 4)]
    if not tag_hits and f["startup"]["industry"].lower() in interests:
        tag_hits = [f["startup"]["industry"]]
    if tag_hits:
        reasons.append(f"Your interests overlap with their focus: {', '.join(tag_hits[:2])}")
        points += 25
    return (min(100, points) if reasons else 0), reasons, email, strong


def score_industry(pref_industries: list[str], startup: dict, interests: list[str]):
    if not pref_industries:
        return None
    ind = startup["industry"].lower()
    if any(p.lower() == ind for p in pref_industries):
        return 100
    related = RELATED_INDUSTRIES.get(startup["industry"], set())
    if any(p in related for p in pref_industries):
        return 60
    if any(startup["industry"].lower() in i.lower() for i in interests or []):
        return 50
    return 10


def score_role(pref_role: str, startup_roles: list[str]):
    if not pref_role:
        return None, ""
    pf = role_family(pref_role)
    if any(_norm(pref_role) == _norm(r) for r in startup_roles):
        return 100, next(r for r in startup_roles if _norm(pref_role) == _norm(r))
    best, best_role = 0, ""
    for r in startup_roles:
        rf = role_family(r)
        if pf & rf:
            score = 90
        elif any(ADJACENT.get(p, set()) & rf for p in pf):
            score = 60
        else:
            score = 10
        if score > best:
            best, best_role = score, r
    return best, best_role


def score_location(pref_locations: list[str], startup_loc: str, work_mode: str):
    locs = [l for l in (pref_locations or []) if l]
    if not locs or any("anywhere" in l.lower() for l in locs):
        return None
    if any("ncr" in l.lower() or l.lower() == "delhi" for l in locs):
        locs = locs + ["Delhi", "Gurugram", "Noida"]
    loc = startup_loc.lower()
    if any(l.lower() in loc or loc.split(" /")[0] in l.lower() for l in locs):
        return 100
    return 50 if (work_mode or "").lower() == "remote" else 20


def score_stage(pref_stages: list[str], stage: str):
    if not pref_stages:
        return None
    return 100 if stage in pref_stages else 30


def rank_founders(candidate: dict, prefs: dict, founders: list[dict]) -> list[dict]:
    sims = similarity_scores(candidate_text(candidate), {f["id"]: founder_doc(f) for f in founders})
    results = []
    for f in founders:
        s = f["startup"]
        comps, reasons = {}, []

        comps["skills"], exact, related = score_skills(candidate.get("skills", []), s["skills"])
        if exact:
            reasons.append(f"Your {', '.join(exact[:3])} {'skill matches' if len(exact) == 1 else 'skills match'} what {s['name']} builds with")
        elif related:
            reasons.append(f"Adjacent skills: {related[0]}")

        comps["common"], common_reasons, common_email, n_strong = score_common(candidate, f)
        strong_reasons, weak_reasons = common_reasons[:n_strong], common_reasons[n_strong:]
        reasons = strong_reasons + reasons  # shared background (college/company) is the strongest hook

        comps["semantic"] = sims.get(f["id"])
        if comps["semantic"] is not None and comps["semantic"] >= 70:
            reasons.append(f"Your projects and experience read closely to {s['name']}'s product ({', '.join(s['tags'][:2])})")

        comps["industry"] = score_industry(prefs.get("industries", []), s, candidate.get("interests", []))
        if comps["industry"] == 100:
            reasons.append(f"{s['industry']} is one of your preferred industries")

        comps["role"], role_hit = score_role(prefs.get("preferred_role", ""), s["roles"])
        if comps["role"] and comps["role"] >= 90:
            reasons.append(f"They hire for roles like {role_hit}")

        comps["location"] = score_location(prefs.get("locations", []), s["location"], prefs.get("work_mode", ""))
        if comps["location"] == 100:
            reasons.append(f"Based in your preferred location ({s['location']})")

        comps["stage"] = score_stage(prefs.get("stages", []), s["stage"])
        reasons += weak_reasons  # same city / overlapping interests: true but weak, so listed last

        total = avail = 0.0
        for k, w in WEIGHTS.items():
            v = comps.get(k)
            if v is not None:
                total += v * w
                avail += w
        score = round(total / avail) if avail else 0
        # Two sub-scores the UI shows side by side: how well the candidate fits the
        # company's work (everything except common ground), and how strong the
        # personal connection is (shared college, employer, city, interests).
        fit_t = fit_w = 0.0
        for k, w in WEIGHTS.items():
            if k != "common" and comps.get(k) is not None:
                fit_t += comps[k] * w
                fit_w += w
        results.append({
            "founder_id": f["id"],
            "match_score": int(score),
            "career_fit": round(fit_t / fit_w) if fit_w else 0,
            "connection": round(comps["common"] or 0),
            "components": {k: (None if v is None else round(float(v))) for k, v in comps.items()},
            "evidence": round(avail / sum(WEIGHTS.values()) * 100),
            "matching_skills": exact,
            "related_skills": related,
            "common_ground": common_reasons,
            "common_ground_email": common_email,
            "shared_background": strong_reasons,
            "reasons": reasons[:4] or [f"{s['name']} works on {', '.join(s['tags'][:2])}"],
        })
    results.sort(key=lambda r: (-r["match_score"], -len(r["shared_background"]), r["founder_id"]))
    return results
