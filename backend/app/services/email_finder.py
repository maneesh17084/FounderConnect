"""Founder email finding + verification (free tier of the pipeline).

Stage 1  Official domain       from our sourced startup record (website -> domain)
Stage 2  Candidate addresses   common B2B patterns, ordered by how often startups use them
Stage 3  Syntax check          email-validator (RFC rules)
Stage 4  Domain check          DNS MX lookup (does the domain accept mail at all?)
Stage 5  Mailbox check         NOT done here. SMTP RCPT probing from a home IP is unreliable
                               (outbound port 25 is usually blocked, greylisting, catch-all
                               domains), and probing real people's inboxes from a test tool is
                               poor etiquette. In production this stage is a paid verifier that
                               probes from warmed IPs (see METHODOLOGY.md for cost per 1,000).

Status vocabulary (stored on Contact.status):
  published         address found in a public professional source (not used in this sample)
  mailbox_verified  a permitted verifier confirmed the mailbox exists
  domain_valid      domain has MX records; individual mailbox NOT confirmed
  no_mx             domain resolves but publishes no mail servers
  invalid           syntax or domain failed
  unchecked         DNS checks skipped (offline / disabled)

A domain having MX records says nothing about whether `first@domain` exists,
so we never label a pattern guess as verified.
"""
import re
import unicodedata
from datetime import datetime, timezone

STATUSES = {
    "published": "Found in a public professional source",
    "mailbox_verified": "Mailbox confirmed by a verifier",
    "domain_valid": "Domain accepts email; mailbox not confirmed",
    "no_mx": "Domain publishes no mail servers",
    "invalid": "Address or domain failed validation",
    "unchecked": "Not checked yet",
}

# Ordered by observed prevalence for founders at small/medium companies.
PATTERNS = [
    ("first", "{first}@{domain}"),
    ("first.last", "{first}.{last}@{domain}"),
    ("firstlast", "{first}{last}@{domain}"),
    ("flast", "{f}{last}@{domain}"),
    ("first_last", "{first}_{last}@{domain}"),
    ("f.last", "{f}.{last}@{domain}"),
    ("firstl", "{first}{l}@{domain}"),
]


def _ascii(s: str) -> str:
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()


def name_parts(full_name: str) -> tuple[str, str]:
    parts = [re.sub(r"[^a-z]", "", _ascii(p)) for p in full_name.split()]
    parts = [p for p in parts if p]
    if not parts:
        return "", ""
    # "SR Rishikesh" -> initials-only first token: use the real name as first
    if len(parts) > 1 and len(parts[0]) <= 2:
        return parts[1], parts[-1] if len(parts) > 2 else parts[0]
    return parts[0], parts[-1] if len(parts) > 1 else ""


def candidate_emails(full_name: str, domain: str) -> list[dict]:
    first, last = name_parts(full_name)
    out, seen = [], set()
    for label, pat in PATTERNS:
        if "{last}" in pat or "{l}" in pat:
            if not last:
                continue
        addr = pat.format(first=first, last=last, f=first[:1], l=last[:1], domain=domain)
        if addr not in seen:
            seen.add(addr)
            out.append({"pattern": label, "email": addr})
    return out


def check_syntax(email: str) -> bool:
    from email_validator import EmailNotValidError, validate_email

    try:
        validate_email(email, check_deliverability=False)
        return True
    except EmailNotValidError:
        return False


_mx_cache: dict[str, tuple[str, list[str]]] = {}
_checked_at: dict[str, datetime] = {}   # when each cached domain result was looked up


def load_snapshot(path) -> int:
    """Prime the MX cache from a dated snapshot (data/email_checks.json) so a cold
    start does not need live DNS. Returns the number of domains loaded."""
    import json

    try:
        data = json.loads(open(path, encoding="utf-8").read())
    except (OSError, ValueError):
        return 0
    for domain, r in data.get("domains", {}).items():
        _mx_cache[domain] = (r["status"], r.get("mx_hosts", []))
        if r.get("checked_at"):
            _checked_at[domain] = datetime.fromisoformat(r["checked_at"])
    return len(data.get("domains", {}))


def forget_domain(domain: str) -> None:
    _mx_cache.pop(domain, None)
    _checked_at.pop(domain, None)


def check_domain(domain: str, timeout: float = 4.0) -> tuple[str, list[str]]:
    """Return (status, mx_hosts) for a domain. Cached per process."""
    if domain in _mx_cache:
        return _mx_cache[domain]
    import dns.exception
    import dns.resolver

    try:
        answers = dns.resolver.resolve(domain, "MX", lifetime=timeout)
        # Keep MX priority order (lowest preference first): the primary host is the one that answers RCPT TO.
        ranked = sorted((r.preference, str(r.exchange).rstrip(".").lower()) for r in answers if str(r.exchange) not in (".", ""))
        hosts = list(dict.fromkeys(h for _, h in ranked))
        result = ("domain_valid", hosts) if hosts else ("no_mx", [])
    except dns.resolver.NXDOMAIN:
        result = ("invalid", [])
    except dns.resolver.NoAnswer:
        result = ("no_mx", [])
    except (dns.exception.Timeout, dns.resolver.NoNameservers, Exception):
        return ("unchecked", [])  # network problem: don't cache
    _mx_cache[domain] = result
    _checked_at[domain] = datetime.now(timezone.utc)
    return result


def mail_provider(mx_hosts: list[str]) -> str:
    """Classify by the primary (highest-priority) MX host; a backup host does not change who answers first."""
    joined = mx_hosts[0] if mx_hosts else ""
    if "google" in joined:
        return "Google Workspace"
    if "outlook" in joined or "microsoft" in joined:
        return "Microsoft 365"
    if "zoho" in joined:
        return "Zoho Mail"
    if "fortimail" in joined:
        return "Fortinet FortiMail"
    if any(k in joined for k in ("pphosted", "mimecast", "barracuda", "trendmicro")):
        return "Security gateway (Proofpoint/Mimecast/Barracuda/Trend Micro)"
    return "Other" if mx_hosts else ""


def find_email(full_name: str, domain: str, dns_checks: bool = True) -> dict:
    cands = [c for c in candidate_emails(full_name, domain) if check_syntax(c["email"])]
    if not cands:
        return {"best_guess": "", "candidates": [], "status": "invalid", "mx_hosts": [], "notes": "Could not build a valid address"}
    status, hosts = check_domain(domain) if dns_checks else ("unchecked", [])
    provider = mail_provider(hosts)
    notes = f"Pattern guess ({cands[0]['pattern']}). "
    if status == "domain_valid":
        notes += f"Domain MX OK via {provider}. Mailbox not confirmed: needs a verifier or a published source."
        if provider == "Google Workspace":
            notes += (" Google Workspace normally rejects unknown mailboxes at RCPT, so a verifier can confirm"
                      " this address (unless the domain uses a catch-all route).")
    elif status == "no_mx":
        notes += "Domain has no MX records; email to this domain will bounce."
    elif status == "unchecked":
        notes += "DNS checks skipped or failed."
    return {
        "best_guess": cands[0]["email"] if status in ("domain_valid", "unchecked") else "",
        "candidates": cands,
        "status": status,
        "mx_hosts": hosts,
        "notes": notes,
        "checked_at": (_checked_at.get(domain) or datetime.now(timezone.utc)) if status != "unchecked" else None,
    }
