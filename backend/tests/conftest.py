import os
import sys
import tempfile
from pathlib import Path

# Isolated DB + SMTP port for tests, set before the app is imported.
_tmp = Path(tempfile.mkdtemp(prefix="fc-test-"))
os.environ["DATABASE_URL"] = os.getenv("TEST_DATABASE_URL") or f"sqlite:///{(_tmp / 'test.db').as_posix()}"
os.environ["SMTP_HOST"] = "127.0.0.1"
os.environ["SMTP_PORT"] = "2526"
os.environ["SMTP_USER"] = ""
os.environ["TEST_RECIPIENT"] = "me@test.local"
os.environ["DEV_SMTP"] = "true"
os.environ["DEV_INBOX_DIR"] = str(_tmp / "inbox")
os.environ["LLM_ENABLED"] = "false"       # deterministic templates in tests
os.environ["EMAIL_DNS_CHECKS"] = "false"  # no network in tests
os.environ["RATE_LIMITS"] = "false"       # the limiter has its own unit test

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest  # noqa: E402

SAMPLES = Path(__file__).resolve().parents[2] / "data" / "sample_resumes"


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as c:
        yield c
