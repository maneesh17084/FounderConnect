"""SMTP sender with a hard, server-side recipient allowlist.

The ONLY address this module will deliver to is TEST_RECIPIENT from the
environment. Founder addresses are never passed in here, and any other
recipient raises before a socket is opened.
"""
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import make_msgid

from .. import config


class SendBlocked(Exception):
    """Raised when a send would go anywhere other than the configured test inbox."""


class SendFailed(Exception):
    pass


def allowed_recipient() -> str:
    if not config.TEST_RECIPIENT:
        raise SendBlocked("TEST_RECIPIENT is not configured in .env; test sends are disabled.")
    return config.TEST_RECIPIENT


def send_test_email(subject: str, body: str, recipient: str | None = None, founder_label: str = "",
                    candidate_id: int | None = None, attachment: tuple[str, str, bytes] | None = None) -> dict:
    """attachment: optional (filename, mime type, bytes), e.g. the candidate's CV."""
    allowed = allowed_recipient()
    if recipient and recipient.strip().lower() != allowed.lower():
        raise SendBlocked(f"Only the configured test inbox ({allowed}) can receive emails in assignment mode.")
    if "\n" in subject or "\r" in subject:
        raise SendFailed("Invalid subject line.")

    msg = EmailMessage()
    msg["Subject"] = f"[TEST] {subject}"
    msg["From"] = config.SENDER_EMAIL
    msg["To"] = allowed
    msg["Message-ID"] = make_msgid(domain="founderconnect.local")
    msg["X-FounderConnect-Mode"] = "test-send"
    if candidate_id is not None:
        # Lets the in-app test inbox show each session only its own messages.
        msg["X-FounderConnect-Candidate"] = str(candidate_id)
    banner = (f"--- FounderConnect test send. In production this would go to {founder_label}. "
              f"It was delivered only to your test inbox. ---\n\n") if founder_label else ""
    msg.set_content(banner + body)
    if attachment:
        filename, mime, data = attachment
        maintype, _, subtype = (mime or "application/octet-stream").partition("/")
        msg.add_attachment(data, maintype=maintype, subtype=subtype or "octet-stream", filename=filename)

    if config.SMTP_MODE == "capture":
        from .dev_inbox import save
        save(msg.as_bytes())
        return {"recipient": allowed, "message_id": msg["Message-ID"], "attachment": attachment[0] if attachment else None}

    try:
        if config.SMTP_USE_SSL:
            server = smtplib.SMTP_SSL(config.SMTP_HOST, config.SMTP_PORT, timeout=15,
                                      context=ssl.create_default_context())
        else:
            server = smtplib.SMTP(config.SMTP_HOST, config.SMTP_PORT, timeout=15)
        with server:
            if config.SMTP_USE_TLS and not config.SMTP_USE_SSL:
                server.starttls(context=ssl.create_default_context())
            if config.SMTP_USER:
                server.login(config.SMTP_USER, config.SMTP_PASSWORD)
            refused = server.send_message(msg, to_addrs=[allowed])
            if refused:
                raise SendFailed(f"Server refused recipient: {refused}")
    except (SendBlocked, SendFailed):
        raise
    except (OSError, smtplib.SMTPException) as e:
        raise SendFailed(f"SMTP error ({config.SMTP_HOST}:{config.SMTP_PORT}): {e}") from e
    return {"recipient": allowed, "message_id": msg["Message-ID"], "attachment": attachment[0] if attachment else None}
