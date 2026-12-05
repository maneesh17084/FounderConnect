"""Skill vocabulary + normalisation.

Canonical skill name -> list of aliases (matched case-insensitively on word boundaries).
Keeping one canonical spelling makes candidate/startup skill overlap reliable.
"""
import re

SKILL_ALIASES: dict[str, list[str]] = {
    "Python": ["python"],
    "Java": ["java"],
    "JavaScript": ["javascript", "js", "es6"],
    "TypeScript": ["typescript"],
    "Go": ["golang", "go lang"],
    "C++": ["c\\+\\+", "cpp"],
    "C": ["c programming", "c language"],
    "Kotlin": ["kotlin"],
    "Swift": ["swift"],
    "Ruby": ["ruby"],
    "Ruby on Rails": ["ruby on rails", "rails"],
    "PHP": ["php"],
    "Rust": ["rust"],
    "MATLAB": ["matlab"],
    "SQL": ["sql"],
    "MySQL": ["mysql"],
    "PostgreSQL": ["postgresql", "postgres"],
    "MongoDB": ["mongodb", "mongo"],
    "Redis": ["redis"],
    "Kafka": ["kafka"],
    "React": ["react", "react.js", "reactjs"],
    "React Native": ["react native"],
    "Vue.js": ["vue", "vue.js", "vuejs"],
    "Node.js": ["node", "node.js", "nodejs", "express.js", "expressjs"],
    "Django": ["django"],
    "Flask": ["flask"],
    "FastAPI": ["fastapi"],
    "Spring Boot": ["spring boot"],
    "Electron": ["electron"],
    "HTML/CSS": ["html", "css", "tailwind", "tailwindcss"],
    "Android": ["android"],
    "APIs": ["rest api", "rest apis", "restful", "graphql", "api development", "apis"],
    "Docker": ["docker"],
    "Kubernetes": ["kubernetes", "k8s"],
    "AWS": ["aws", "amazon web services", "ec2", "s3", "lambda"],
    "GCP": ["gcp", "google cloud"],
    "Azure": ["azure"],
    "Linux": ["linux", "unix", "bash"],
    "Git": ["git", "github", "gitlab"],
    "Machine Learning": ["machine learning", "ml", "scikit-learn", "sklearn", "xgboost"],
    "Deep Learning": ["deep learning", "neural networks", "cnn", "rnn", "transformers"],
    "PyTorch": ["pytorch", "torch"],
    "TensorFlow": ["tensorflow", "keras"],
    "NLP": ["nlp", "natural language processing", "spacy", "nltk"],
    "LLMs": ["llm", "llms", "large language models", "langchain", "rag", "prompt engineering", "openai api", "ollama"],
    "Computer Vision": ["computer vision", "opencv", "image processing", "yolo"],
    "Data Science": ["data science", "pandas", "numpy", "statistics", "data analysis"],
    "Data Engineering": ["data engineering", "etl", "airflow", "spark", "pyspark", "data pipelines"],
    "Power BI": ["power bi", "powerbi", "tableau"],
    "CUDA": ["cuda"],
    "Distributed Systems": ["distributed systems", "microservices"],
    "Embedded Systems": ["embedded", "embedded systems", "microcontroller", "arduino", "raspberry pi", "stm32", "rtos"],
    "IoT": ["iot", "internet of things"],
    "Control Systems": ["control systems", "pid control"],
    "Simulation": ["simulation", "ansys", "simulink", "cfd"],
    "CAD": ["cad", "solidworks", "autocad", "fusion 360"],
    "Selenium": ["selenium", "playwright", "cypress"],
    "Video Streaming": ["video streaming", "hls", "webrtc", "ffmpeg"],
    "Design Systems": ["figma", "design systems", "ui/ux", "ux design", "ui design"],
    "SRE": ["sre", "site reliability"],
}

_PATTERNS = {
    canon: re.compile(r"(?<![\w+#.])(?:" + "|".join(aliases) + r")(?![\w+#])", re.IGNORECASE)
    for canon, aliases in SKILL_ALIASES.items()
}
_CANON_LOWER = {c.lower(): c for c in SKILL_ALIASES}


def extract_skills(text: str) -> list[str]:
    """Return canonical skills mentioned in free text."""
    found = []
    for canon, pat in _PATTERNS.items():
        if pat.search(text or ""):
            found.append(canon)
    # "C" alone is too ambiguous; "React Native" implies React-ish experience but keep both explicit.
    return found


def normalize_skill(skill: str) -> str:
    s = (skill or "").strip()
    if not s:
        return ""
    if s.lower() in _CANON_LOWER:
        return _CANON_LOWER[s.lower()]
    for canon, pat in _PATTERNS.items():
        m = pat.fullmatch(s)
        if m:
            return canon
    return s


def normalize_skills(skills: list[str]) -> list[str]:
    out, seen = [], set()
    for s in skills or []:
        n = normalize_skill(s)
        if n and n.lower() not in seen:
            seen.add(n.lower())
            out.append(n)
    return out


# Skills that are close enough to count as partial overlap.
RELATED = {
    "React": {"React Native", "JavaScript", "TypeScript"},
    "React Native": {"React"},
    "Node.js": {"JavaScript", "TypeScript"},
    "JavaScript": {"TypeScript", "Node.js", "React"},
    "TypeScript": {"JavaScript"},
    "Machine Learning": {"Deep Learning", "Data Science", "PyTorch", "TensorFlow"},
    "Deep Learning": {"Machine Learning", "PyTorch", "TensorFlow"},
    "PyTorch": {"Deep Learning", "TensorFlow"},
    "TensorFlow": {"Deep Learning", "PyTorch"},
    "NLP": {"LLMs"},
    "LLMs": {"NLP"},
    "Data Science": {"Machine Learning"},
    "SQL": {"MySQL", "PostgreSQL"},
    "MySQL": {"SQL", "PostgreSQL"},
    "PostgreSQL": {"SQL", "MySQL"},
    "Django": {"Python"},
    "FastAPI": {"Python", "APIs"},
    "Flask": {"Python", "APIs"},
    "Kotlin": {"Android", "Java"},
    "Android": {"Kotlin", "Java"},
    "Docker": {"Kubernetes"},
    "Kubernetes": {"Docker"},
}
