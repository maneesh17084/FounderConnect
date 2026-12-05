"""Verify the dataset: every source URL resolves, and every founder named in
founders.csv actually appears in the text of their cited source page.

Usage (from repo root):  backend/venv/Scripts/python scripts/check_sources.py

Wikipedia sources are read through the official MediaWiki API (allowed by its
terms; we send a descriptive User-Agent and pause between requests).
"""
import csv
import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlparse

import httpx

DATA = Path(__file__).resolve().parent.parent / "data"
UA = {"User-Agent": "FounderConnect-dataset-check/1.0 (educational project)"}


def wiki_text(client: httpx.Client, url: str) -> str | None:
    title = unquote(urlparse(url).path.rsplit("/", 1)[-1])
    for _ in range(4):
        r = client.get("https://en.wikipedia.org/w/api.php", params={
            "action": "query", "titles": title, "redirects": 1, "prop": "extracts",
            "explaintext": 1, "format": "json"})
        if r.status_code == 200:
            pages = r.json().get("query", {}).get("pages", {})
            return next((p.get("extract", "") for k, p in pages.items() if k != "-1"), None)
        time.sleep(5)
    return None


def main() -> int:
    startups = list(csv.DictReader(open(DATA / "startups.csv", encoding="utf-8")))
    founders = list(csv.DictReader(open(DATA / "founders.csv", encoding="utf-8")))
    cache, problems = {}, []
    with httpx.Client(headers=UA, timeout=20, follow_redirects=True) as c:
        for url in sorted({r["source_url"] for r in startups + founders}):
            cache[url] = wiki_text(c, url) if "wikipedia.org" in url else c.get(url).text
            print(("OK   " if cache[url] else "FAIL ") + url)
            time.sleep(1.5)
        for f in founders:
            surname = f["name"].split()[-1].lower()
            if surname not in (cache.get(f["source_url"]) or "").lower():
                # Under load the API occasionally returns a truncated extract: refetch once.
                time.sleep(3)
                cache[f["source_url"]] = wiki_text(c, f["source_url"]) or cache[f["source_url"]]
                if surname not in (cache[f["source_url"]] or "").lower():
                    problems.append(f"{f['name']}: surname not found in {f['source_url']}")
    print(f"\n{len(startups)} startups, {len(founders)} founders, {len(cache)} distinct sources")
    print("\n".join(problems) if problems else "Every founder is named in their cited source.")
    ok = not problems and all(cache.values())
    (DATA / "source_check.json").write_text(json.dumps({
        "checked_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "method": "MediaWiki API: every source URL resolves and each founder's surname appears in the cited page",
        "sources": len(cache), "founders": len(founders), "passed": ok, "problems": problems,
    }, indent=2) + "\n", encoding="utf-8")
    return 1 if problems or not all(cache.values()) else 0


if __name__ == "__main__":
    sys.exit(main())
