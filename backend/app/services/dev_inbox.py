"""Built-in local SMTP catcher (a zero-dependency stand-in for Mailpit).

When SMTP points at localhost:1025 and nothing is listening there yet, the API
starts this catcher on startup. Every message it receives is written to
backend/dev_inbox/*.eml and can be read at GET /api/dev/inbox. Nothing leaves
the machine.
"""
import email
import email.parser
import socket
import time
from email import policy
from pathlib import Path

from .. import config

INBOX_DIR = config.DEV_INBOX_DIR
_controller = None


def save(raw: bytes) -> str:
    """Store one message in the test inbox folder. Used by the SMTP catcher and by capture mode."""
    INBOX_DIR.mkdir(parents=True, exist_ok=True)
    name = f"{time.strftime('%Y%m%d-%H%M%S')}-{int(time.time() * 1000) % 1000:03d}.eml"
    (INBOX_DIR / name).write_bytes(raw)
    return name


class _Handler:
    async def handle_DATA(self, server, session, envelope):
        raw = envelope.original_content or envelope.content
        save(raw if isinstance(raw, bytes) else raw.encode())
        return "250 Message accepted for delivery"


def _port_in_use(host: str, port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex((host, port)) == 0


def should_run() -> bool:
    return config.DEV_SMTP and config.SMTP_HOST in ("localhost", "127.0.0.1") and not config.SMTP_USER


def start() -> str:
    """Start the catcher if appropriate. Returns a human-readable state."""
    global _controller
    if config.SMTP_MODE == "capture":
        return "capture (messages are stored in the test inbox, no SMTP)"
    if not should_run():
        return "disabled (external SMTP configured)"
    if _controller is not None:
        return "running"
    if _port_in_use("127.0.0.1", config.SMTP_PORT):
        return f"external server already on port {config.SMTP_PORT} (e.g. Mailpit)"
    from aiosmtpd.controller import Controller

    controller = Controller(_Handler(), hostname="127.0.0.1", port=config.SMTP_PORT)
    try:
        controller.start()
    except OSError:
        # Another process took the port between the check above and the bind (two servers starting
        # at once). Test sends then go to that process; the API itself must still start.
        return f"external server already on port {config.SMTP_PORT}"
    _controller = controller
    return "running"


def stop():
    global _controller
    if _controller is not None:
        _controller.stop()
        _controller = None


def state() -> str:
    if config.SMTP_MODE == "capture":
        return "capture"
    if not should_run():
        return "disabled"
    return "running" if _controller is not None else "external"


def delete_for(candidate_id: int) -> int:
    """Remove a deleted profile's test emails, so a later profile can never see them."""
    if not INBOX_DIR.exists():
        return 0
    parser, n = email.parser.BytesHeaderParser(), 0
    for path in INBOX_DIR.glob("*.eml"):
        with path.open("rb") as f:
            owner = str(parser.parse(f)["X-FounderConnect-Candidate"] or "").strip()
        if owner == str(candidate_id):
            path.unlink(missing_ok=True)
            n += 1
    return n


def list_messages(candidate_id: int | None = None, limit: int = 50) -> list[dict]:
    """Newest first. With candidate_id, only messages sent from that candidate's session."""
    if not INBOX_DIR.exists():
        return []
    out = []
    for path in sorted(INBOX_DIR.glob("*.eml"), reverse=True):
        if len(out) >= limit:
            break
        msg = email.message_from_bytes(path.read_bytes(), policy=policy.default)
        if candidate_id is not None and str(msg["X-FounderConnect-Candidate"] or "").strip() != str(candidate_id):
            continue
        body = msg.get_body(preferencelist=("plain",))
        out.append({
            "id": path.stem, "subject": " ".join(str(msg["Subject"] or "").split()), "from": str(msg["From"] or ""),
            "to": str(msg["To"] or "").strip(),
            "date": msg["Date"] or path.stem, "body": body.get_content() if body else "",
            "attachments": [{"filename": a.get_filename() or "attachment", "type": a.get_content_type(),
                             "size": len(a.get_payload(decode=True) or b"")} for a in msg.iter_attachments()],
        })
    return out
