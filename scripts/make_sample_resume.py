"""Generate a FICTIONAL sample resume (PDF + DOCX) for demos and tests.

Usage (from repo root):  backend/venv/Scripts/python scripts/make_sample_resume.py
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "sample_resumes"

LINES = [
    ("Aarav Sharma", 20, True),
    ("aarav.sharma.demo@example.com | +91 98765 43210 | Bengaluru, India | github.com/aarav-demo", 9, False),
    ("", 6, False),
    ("SUMMARY", 12, True),
    ("Final-year CS student who likes building AI products end to end, from data pipelines to the UI.", 10, False),
    ("", 6, False),
    ("EDUCATION", 12, True),
    ("B.Tech in Computer Science and Engineering, IIT Delhi  2022 - 2026", 10, False),
    ("CGPA 8.4/10", 10, False),
    ("", 6, False),
    ("EXPERIENCE", 12, True),
    ("Software Development Intern | Fintrail Labs  May 2025 - Jul 2025", 10, False),
    ("• Built FastAPI microservices for UPI transaction categorisation used by 3 internal teams.", 10, False),
    ("• Cut p95 latency of the reconciliation API by 40% with Redis caching and PostgreSQL indexes.", 10, False),
    ("Machine Learning Research Intern | Speech Lab, IIT Delhi  Dec 2024 - Feb 2025", 10, False),
    ("• Fine-tuned Whisper-small on Hindi speech; improved WER by 12% using PyTorch.", 10, False),
    ("", 6, False),
    ("PROJECTS", 12, True),
    ("Indic Voice Translator | Python, PyTorch, FastAPI, React", 10, False),
    ("• Speech-to-text and translation for Hindi and Tamil with a React front end and a FastAPI backend.", 10, False),
    ("Resume Matcher | Python, NLP, Docker", 10, False),
    ("• Ranks job descriptions against a resume using TF-IDF and sentence embeddings.", 10, False),
    ("", 6, False),
    ("SKILLS", 12, True),
    ("Languages: Python, JavaScript, TypeScript, SQL, C++", 10, False),
    ("Frameworks: React, FastAPI, Node.js, PyTorch, Tailwind", 10, False),
    ("Tools: Git, Docker, AWS, Linux, PostgreSQL, Redis", 10, False),
    ("", 6, False),
    ("INTERESTS", 12, True),
    ("Generative AI, Indic languages, Open source, FinTech", 10, False),
]


def make_pdf(path: Path):
    import fitz

    doc = fitz.open()
    page = doc.new_page()
    y = 50
    for text, size, bold in LINES:
        if text:
            page.insert_text((50, y), text, fontsize=size, fontname="hebo" if bold else "helv")
        y += size + 6
    doc.save(path)


def make_docx(path: Path):
    from docx import Document

    d = Document()
    for text, size, bold in LINES:
        p = d.add_paragraph()
        r = p.add_run(text)
        r.bold = bold
    d.save(path)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    make_pdf(OUT / "sample_resume_aarav.pdf")
    make_docx(OUT / "sample_resume_aarav.docx")
    print("Wrote", *sorted(p.name for p in OUT.iterdir()))
