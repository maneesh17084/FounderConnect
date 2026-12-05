"""Thin client for a local Ollama server. Everything here is optional:
callers must handle `None` and fall back to deterministic logic."""
import json
import time

import httpx

from ..config import LLM_ENABLED, OLLAMA_MODEL, OLLAMA_URL

_status_cache = {"at": 0.0, "value": None}


def status() -> dict:
    """Is Ollama reachable and is the configured model pulled? Cached for 30s."""
    now = time.time()
    if _status_cache["value"] is not None and now - _status_cache["at"] < 30:
        return _status_cache["value"]
    value = {"enabled": LLM_ENABLED, "available": False, "model": OLLAMA_MODEL, "reason": ""}
    if not LLM_ENABLED:
        value["reason"] = "LLM disabled via LLM_ENABLED=false"
    else:
        try:
            r = httpx.get(f"{OLLAMA_URL}/api/tags", timeout=1.5)
            r.raise_for_status()
            names = [m.get("name", "") for m in r.json().get("models", [])]
            base = OLLAMA_MODEL.split(":")[0]
            if any(n == OLLAMA_MODEL or n.split(":")[0] == base for n in names):
                value["available"] = True
            else:
                value["reason"] = f"Ollama is running but model '{OLLAMA_MODEL}' is not pulled (ollama pull {OLLAMA_MODEL})"
        except Exception:
            value["reason"] = f"Ollama not reachable at {OLLAMA_URL}"
    _status_cache.update(at=now, value=value)
    return value


def generate_json(prompt: str, system: str = "", timeout: float = 120.0, temperature: float = 0.4) -> dict | None:
    """Ask the local model for a JSON object. Returns None on any failure."""
    if not status()["available"]:
        return None
    try:
        r = httpx.post(
            f"{OLLAMA_URL}/api/generate",
            json={
                "model": OLLAMA_MODEL,
                "prompt": prompt,
                "system": system,
                "stream": False,
                "format": "json",
                "options": {"temperature": temperature},
            },
            timeout=timeout,
        )
        r.raise_for_status()
        data = json.loads(r.json().get("response", "{}"))
        return data if isinstance(data, dict) else None
    except Exception:
        return None
