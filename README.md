# FounderConnect

A cold-outreach tool for students and early-career engineers who want to work at Indian startups.
Upload your CV, get a ranked list of founders with the reasons each one is relevant to you, open
a source-backed profile, generate a short personal email from verified facts, edit it, test-send
it to your own inbox, and track what happened next.

Built for the Proofr Founding Full-Stack internship assignment (reference tool: mpped.com).
The approach and trade-offs are in [METHODOLOGY.md](METHODOLOGY.md).

**No API keys. No paid services.** Everything runs locally and for free.

| Flow step | Where |
|---|---|
| Add your background (PDF/DOCX upload or manual entry, editable review, plus hometown, school and activities) | `/onboarding` |
| Find the right people (ranked, explained, filterable, sortable by personal connection; batch-draft emails) | `/discover` |
| Profile view (founder + company + sources + match breakdown + email-finding result) | `/founders/:id` |
| Review and send (tone, edit, preview, CV attached, test send to your own inbox only; follow-up and thank-you emails) | `/compose/:founderId` |
| Track outreach (table or board, statuses up to Meeting booked, activity log, CSV export, local test inbox) | `/outreach` |
| Analytics (sends, replies, meetings over 7/30/90 days or all time) | `/dashboard` |
| Dataset and email-finding results, public | `/data` |

**How it works video:** the landing page's *How it works* links play a two-minute walkthrough
(`frontend/public/demo/founderconnect-demo.mp4`) recorded from the real app with
`scripts/record_demo.py` (Playwright, captions and cursor overlaid, then encoded to H.264 with ffmpeg).

## Quick start

Requirements: **Python 3.11+** and **Node.js 18+**. Docker and Ollama are optional.

```bash
git clone <this repo> founderconnect && cd founderconnect
cp .env.example .env            # Windows: copy .env.example .env
```
Open `.env` and set `TEST_RECIPIENT` to your own email address.

**Backend** (terminal 1):
```bash
cd backend
python -m venv venv
venv\Scripts\activate            # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --port 8000
```
On first start the API creates `founderconnect.db`, loads `data/*.csv` and runs the
email-finding pipeline, using the dated MX snapshot in `data/email_checks.json` (refresh it with
`python -m app.seed --snapshot`). API docs: http://localhost:8000/docs

**Frontend** (terminal 2):
```bash
cd frontend
npm install
npm run dev                      # http://localhost:5173
```

**Single-process alternative:** run `npm run build` in `frontend/` once. The backend then serves
the built UI itself at http://localhost:8000.

To try it, click **Try the demo** on the landing page (one click, uses the fictional sample CV), or upload
[`data/sample_resumes/sample_resume_aarav.pdf`](data/sample_resumes) yourself.

### Test sending (never to real founders)
The backend sends **only** to `TEST_RECIPIENT`. Any other recipient is rejected server-side with
HTTP 403, and founder addresses are never passed to the sender at all.

- **Default, zero setup:** with `SMTP_HOST=localhost` and no `SMTP_USER`, the API starts a built-in
  SMTP catcher on port 1025. Sent emails show up in **Outreach → Test inbox**. Nothing leaves your machine.
  If Mailpit is already running on 1025, the app uses Mailpit instead (http://localhost:8025).
- **Real delivery to your own inbox:** in `.env`, use the Gmail block (`smtp.gmail.com:587`, TLS,
  a Google App Password) and set `TEST_RECIPIENT` to your own address.

### Local AI (optional)
```bash
ollama pull qwen2.5:3b           # then keep `ollama serve` running
```
When Ollama is reachable, emails are written by the local model from a fact sheet and checked by a
validator. Without it, or when the model's draft fails validation, the app writes a deterministic
template from the same facts and labels it as such in the UI. The sidebar shows which mode is active.

For heavier semantic matching, `pip install sentence-transformers`. It is detected automatically;
the default is a dependency-free TF-IDF ranker.

## Deploy to Vercel (free Hobby plan)

The repo is ready for Vercel as-is:

| File | Purpose |
|---|---|
| `vercel.json` | builds `frontend/` (static, served by the CDN) and routes `/api/*` to the Python function |
| `api/index.py` | serverless entry point: imports the FastAPI app from `backend/` and seeds the database |
| `requirements.txt` | Python dependencies for the function (local dev still uses `backend/requirements.txt`) |
| `.python-version` | Python 3.12 |
| `.vercelignore` | keeps `venv/`, `node_modules/`, `.env` and local databases out of the upload |

**Option A, from GitHub:** push the repo, then at vercel.com choose *Add New → Project*, import it,
leave the root directory as `./` and click *Deploy*. The settings come from `vercel.json`.

**Option B, from the CLI:**
```bash
npm i -g vercel
vercel            # first run links the project; it creates a preview deployment
vercel --prod
```

What changes on Vercel (the app detects the `VERCEL` environment variable itself):
- **Database:** SQLite lives in `/tmp`, so it is per-instance and resets when the instance goes idle.
  The 37 startups and 82 founders are re-seeded on every cold start from the CSVs and the MX snapshot
  (no live DNS, under a second), and the sidebar warns users that their profile may reset.
  **For persistent data (recommended):** create a free Postgres database (Neon or Supabase), copy its
  connection string and set it as `DATABASE_URL` in *Project → Settings → Environment Variables*, then
  redeploy. Tables are created and seeded automatically. The driver (`psycopg`) is already in
  `requirements.txt`, and the whole test suite passes against PostgreSQL as well as SQLite.
- **Test sends:** there is no SMTP server, so the default is `SMTP_MODE=capture`. "Sent" emails are
  stored and shown under **Outreach → Test inbox**, addressed to `test-inbox@founderconnect.local`.
  Nothing is emailed. To deliver to your own inbox, set the Gmail variables (`SMTP_HOST=smtp.gmail.com`,
  `SMTP_PORT=587`, `SMTP_USE_TLS=true`, `SMTP_USER`, `SMTP_PASSWORD` as an App Password, `SENDER_EMAIL`)
  and `TEST_RECIPIENT`. The recipient allowlist still applies.
- **AI:** Ollama cannot run on Vercel, so emails use the fact-based template. This is labelled in the UI.
- **Uploads:** CVs are limited to 4 MB (Vercel's request limit is 4.5 MB).

## Tests
```bash
cd backend
pytest -q                        # 33 tests: parser, skills, matching, search, email rules, sessions, CV, follow-ups, analytics, full API flow
python ../scripts/check_sources.py   # verifies every source URL and that each founder is named in it
```
The flow test uploads the sample CV and walks the whole flow: preferences, ranking, re-ranking after
a preference change, save, generate, edit, a blocked send to a founder address (403), a successful
test send that is received by the SMTP catcher, then status tracking and dashboard counts.

## Accessibility and performance
- **Accessibility:** axe-core finds no WCAG 2.1 AA violations on any page (landing, onboarding,
  discover, founder profile, compose, outreach, dashboard, profile, data) at desktop and phone widths.
  Lighthouse scores 100 for Accessibility, Best Practices and SEO. Body text meets a 4.5:1 contrast
  ratio on every surface; the dropdowns follow the ARIA combobox pattern and work with the keyboard.
- **Performance:** every page except the landing page is a separate chunk loaded on first visit;
  React and the router are a long-cached vendor chunk; fonts are bundled (no Google Fonts request);
  long card lists use `content-visibility: auto`, and phones get a lighter glass blur. When the backend
  serves the built UI it gzips text responses and caches hashed assets for a year (Vercel's CDN
  does both itself).

## Project structure
```
backend/app/
  main.py               FastAPI app, startup seeding, local inbox, serves built UI
  models.py             SQLAlchemy: Candidate, Preference, Startup, Founder, Contact, Outreach, OutreachEvent
  seed.py               CSV -> DB + email-finding pipeline     (python -m app.seed [--reset] [--no-dns] [--snapshot])
  security.py           anonymous session tokens: each profile is readable only by its own browser
  ratelimit.py          per-IP limits on uploads, generation and test sends
  routes/               profiles, founders + matches, emails, outreach + dashboard
  services/
    resume_parser.py    PyMuPDF / python-docx -> rule-based sections -> optional LLM gap-fill
    skills.py           canonical skill vocabulary + aliases + related skills
    matching.py         hybrid explainable scoring (skills, common ground, similarity, prefs)
    textsim.py          TF-IDF cosine (or sentence-transformers if installed)
    email_writer.py     fact sheet -> Ollama or template -> validator
    email_finder.py     patterns -> syntax -> DNS MX -> status
    email_sender.py     SMTP with hard recipient allowlist
    dev_inbox.py        built-in SMTP catcher for local test sends
frontend/src/           React + Vite + Tailwind; pages/ and components/
data/startups.csv       37 Indian startups (sourced, with selection reason)
data/founders.csv       82 founders (every fact from the cited source)
scripts/                check_sources.py, make_sample_resume.py, record_demo.py (re-records the How-it-works video)
```

## Main API endpoints
`POST /api/profile/upload` · `POST /api/profile` · `PUT /api/profile/{id}` · `PUT /api/profile/{id}/preferences` ·
`GET /api/matches/{candidate_id}?q=&industry=&location=&min_score=` · `GET /api/founders/{id}?candidate_id=` ·
`POST /api/saved` · `POST /api/emails/generate` · `PUT /api/emails/{id}` · `POST /api/emails/{id}/test-send` ·
`GET /api/outreach/{candidate_id}` · `PATCH /api/outreach/{id}/status` · `GET /api/dashboard/{candidate_id}` ·
`GET /api/outreach/{candidate_id}/export.csv` · `POST /api/demo` · `DELETE /api/profile/{id}` ·
`PUT|GET|DELETE /api/profile/{id}/resume` (CV file for attachments) ·
`GET /api/system/status` · `GET /api/dev/inbox`

## Privacy and safety
- **CV attachment (opt-in).** The CV is parsed in memory. If the user leaves "Attach my CV to my emails" ticked,
  the file is also stored with the profile (in the database, so it also works on Vercel/Postgres) and attached to
  every test email; each send can untick it. Only the profile's own session can read or download it, and
  **My profile → CV attachment** can replace or remove it. Deleting the profile deletes the file.
- `.env`, the database and the local inbox are git-ignored. No secrets live in the repo.
- Uploads are limited to 5 MB and checked by extension and magic bytes (PDF `%PDF`, DOCX `PK`).
- "Test sent" status is set only after the SMTP server accepts the message, and cannot be set by hand.
- **Anonymous sessions instead of accounts.** Creating a profile returns a random token once (only its
  SHA-256 hash is stored). Every profile, match, draft, outreach and test-inbox request must carry it in
  `X-Session-Token`; a missing or wrong token gets the same 404 as a profile that does not exist.
  Clearing the browser's storage loses access, and **My profile → Start over** deletes the profile and its history.
- **Rate limits per IP:** 10 CV uploads/min, 30 generations/min, 5 test sends/min (30/hour), 20 new profiles/hour.
  The counters are in memory, so on Vercel each function instance counts separately.
