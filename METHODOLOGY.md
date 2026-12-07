# FounderConnect: Methodology

## Approach

**The problem as I understood it.** Cold outreach to startup founders fails for two reasons. Students
don't know *who* is worth writing to, and when they do write, the email is generic ("Dear Sir, I am
looking for a job"). Mapped solves this for investment banking with three ideas, and I kept all three:

1. Rank people by **what they have in common with you**, not only by keyword fit.
2. Show the **reason** each person is relevant, so the user can trust the ranking.
3. Write a **short email from true facts** that the user reviews and sends.

The assignment changes the domain to Indian startups, requires my own database, and forbids
emailing real founders.

**What I built.** A full-stack web app (React + FastAPI + SQLite) that covers the whole flow:

- Upload a CV (PDF/DOCX) or enter details manually, then review and edit the extracted profile. Like Mapped, it also asks what a CV leaves out: where you grew up, your school and what you do outside work.
- Set preferences: role, industries, cities, stage, and what you're asking for (internship, full-time role or advice).
- Get a ranked list of 82 founders at 37 startups. Each card has a score split into career fit and personal connection, matching skills and the top reasons, and can be re-sorted by personal connection.
- Open a founder profile: background, company, source links, a 7-part match breakdown, and the email-finding result.
- Generate an email in three tones, edit it, preview it, and test-send it with the CV attached (opt-in; the file is kept only for this and can be removed).
- Draft emails for many founders at once, then write a follow-up (after no reply) or a thank-you note (after a reply or meeting) in the same thread.
- Track outreach: saved, draft, test sent, follow up, replied, meeting booked, no response or closed, with an activity log, a board view, CSV export and analytics over a chosen date range.
- Browse the dataset with its sources at `/data`.

**From a minimal brief to a product.** I first wrote down the five Mapped screens as user jobs, then
decided what "works" means for each, and built backend-first so every screen is backed by real data:

| Job | What "done" meant |
|---|---|
| Add background | Parse a real PDF *and* DOCX; never trust parsing blindly, so the user reviews everything |
| Find people | Ranking changes when the profile or preferences change; every score is explained |
| Profile | Every founder fact links to a public source; unknowns shown as "not stated in source" |
| Review & send | Edit, regenerate and change tone; sending is impossible to anyone except the user's own inbox |
| Track | Status is driven by real events (status becomes "sent" only after SMTP accepts) |

I then wrote an end-to-end API test and a browser walkthrough that run the whole flow on the sample CV,
and fixed what they surfaced. Among the fixes: emails credited a project with tech it didn't use, and
"same city" outranked "same college" as a reason.

## Data sourcing

**Size: 37 startups, 82 founders.** The brief says a working approach on a real sample matters more than
size, so I went for depth: every founder, role, prior company and education entry comes from a cited public page.

**How I sourced it.**

1. Drew up a longlist of ~40 Indian startups I would want to work at, across AI, dev tools, fintech,
   spacetech, climate, health, edtech and consumer.
2. For each, pulled the public Wikipedia article through the official MediaWiki API, which is allowed by
   its terms. Companies without a usable article (Razorpay, Groww, Krutrim, Atlan, Practo, Licious, upGrad, Zetwerk, Juspay, Digantara and others) were **dropped** rather than filled from memory, as was Dream11, whose article does not say where it is based. For the early-stage top-up, 45 more candidates were looked up; most (GalaxEye, Exponent Energy, Log9, Battery Smart, Yulu, Kuku FM, Mindgrove, EtherealX, SatSure and others) have no article, Euler Motors' article is too short to use, and QNu Labs' article gives no funding stage to support an "early-stage" label. The ePlane Company was left out because its founder shares a name with an AgniKul co-founder already listed, and the sources do not say whether they are the same person.
3. Extracted founder facts only from that text: names, roles, education, prior employers, founding story.
   Where the source doesn't state education, the field is left blank, and the UI says "not stated in source".
4. Dropped companies headquartered outside India (Innovaccer, Gupshup, Uniphore) to stay on-brief. Where the source says a co-founder has left or stepped back (two at Cars24) or does not say who left (Delhivery), only the founders it clearly describes are listed.
5. Recorded a `source_url` per startup and per founder, plus the official website and domain.
6. `scripts/check_sources.py` re-verifies the dataset: every URL resolves, and every founder's name appears in their cited source (82/82 pass).

**How I chose the ones I'd want to work at.** Three criteria, recorded per startup in a `selection_reason` column:

- **Hard engineering at the core** (Sarvam AI's Indic LLMs, Skyroot and AgniKul rockets, Pixxel satellites, PhonePe's UPI scale).
- **Builder-friendly culture** with a visible track record of young or technical founders (Postman began as a side project; Zepto's founders started at 17; Pixxel's while at BITS).
- **A mix of stages** (early-stage, growth, late-stage), so the "stage" preference actually changes the ranking.

**What's inferred, and labelled as such.** Each startup has `skills` and `roles` lists used for matching.
These are inferred from the product domain (e.g. rockets → embedded/C++), not from job posts, and the
profile page says so. In production they would come from careers pages and engineering blogs.

## Email-finding method

The goal is a probable work address per founder, with an honest confidence label. The pipeline
(`services/email_finder.py`) runs on the real sample at seed time:

| Stage | Method | Cost |
|---|---|---|
| 1. Domain | Official domain from the sourced company website | free |
| 2. Candidates | Ranked patterns: `first@`, `first.last@`, `firstlast@`, `flast@`, `first_last@`, `f.last@`, `firstl@` (handles initials like "SR Rishikesh") | free |
| 3. Syntax | RFC validation (email-validator) | free |
| 4. Domain check | Live DNS MX lookup, and identify the mail provider | free |
| 5. Mailbox check | Paid verifier probes the top pattern, then falls back down the list | paid |
| 6. Fallback | Email-finder API for addresses still unresolved or behind catch-all domains | paid |

**Results on the real sample:** all 37 domains have valid MX records (82/82 founders are
"domain valid, mailbox not confirmed"). Classified by the primary (highest-priority) MX host, 28 of 37 domains
run on **Google Workspace**; Nykaa, Lenskart, PharmEasy and Policybazaar sit behind an email-security gateway
(Proofpoint or Trend Micro), InMobi, OYO and Sarla Aviation use Microsoft 365, Bellatrix Aerospace uses Zoho Mail, and Skyroot uses Fortinet FortiMail. This matters for verification: Google Workspace normally rejects unknown mailboxes at
SMTP `RCPT TO`, so a verifier can confirm or reject a guessed address with high confidence, unless the
company has a catch-all route. Security gateways often accept every recipient at `RCPT TO` and bounce later,
so for the four gateway domains a verifier will usually answer "accept-all / risky" rather than a clean yes or no.

**What I deliberately did not do.** I did not probe mailboxes over SMTP myself. From a home connection,
outbound port 25 is usually blocked and results are unreliable (greylisting, IP reputation), and pinging
real people's inboxes from an assignment tool is poor etiquette. I also never label a pattern guess as
"verified": a domain having MX records says nothing about whether `first@domain` exists. The statuses
used are `published`, `mailbox_verified`, `domain_valid`, `no_mx`, `invalid` and `unchecked`, and every
address also carries its source ("pattern inferred" for all 82 today), the method and the date it was checked.
The MX results are stored with their date in `data/email_checks.json`, so a hosted cold start does not
need live DNS. "Re-check" on a founder profile always runs a fresh lookup.

**Cost per 1,000 founders** (USD list prices from late 2026, which change often; ₹ at an assumed ~₹88/USD):

| Item | Assumption | Cost |
|---|---|---|
| Patterns + syntax + MX | runs locally | $0 |
| Mailbox verification (e.g. MillionVerifier, ~$3.7 per 1k at the 10k tier) | ~1.6 checks per founder until a pattern validates | ~$6 |
| Finder fallback (e.g. Hunter Starter, $49 for 2,000 credits; no credit charged when nothing is found) | ~20% of founders unresolved or catch-all | ~$5 |
| **Data total** | | **~$11 ≈ ₹1,000 per 1,000 founders** |
| Human review of sourced facts | ~1 min per founder when sourcing is scripted | ~17 hours |

For comparison, Hunter alone costs ~$25 per 1,000 found (~₹2,150), and NeverBounce pay-as-you-go
verification is ~$8 per 1,000. The cheapest reliable route is free patterns + MX, then a cheap verifier,
then a paid finder only for the remainder. Research time dominates the money cost, which is why I would
automate sourcing next (see Beyond the product).

## Matching and personalisation

**Ranking** (`services/matching.py`) is a weighted, explainable hybrid. Each component scores 0–100:

| Component | Weight | How |
|---|---|---|
| Technical skills | 35% | Overlap of the candidate's canonical skills with the startup's skills; adjacent skills (React → React Native) count half; 4 strong overlaps = full score |
| Common ground | 15% | Same institute (IIT Delhi = Meesho's founders; any IIT for Rapido), same past employer, incubated at the candidate's institute (AgniKul at IIT Madras), same city, interests matching the startup's focus |
| Profile similarity | 15% | TF-IDF cosine (unigrams + bigrams) between the candidate's projects/experience/summary and the startup + founder text, scaled to the best match |
| Industry | 15% | Preferred industries; related industries get partial credit |
| Role | 10% | Role families (full-stack ~ backend/frontend, ML ~ data) |
| Location / stage | 5% each | Preferred cities (Delhi NCR covers Gurugram and Noida) and company stage |

Components without evidence (e.g. no location preference) are **excluded and the weights rescaled**,
and the UI shows "evidence completeness" so a high score built on little data is visible. Common ground
is split into **strong** (college, employer) and **weak** (city, interests). Strong items lead the
explanation and earn a "Shared background" badge; weak ones are listed last. The weights are judgment
calls, not fitted values; with real usage I would learn them from reply rates.

**Keeping each email true and personal** (`services/email_writer.py`):

1. **Fact sheet first.** The email may only use the candidate's reviewed profile, the sourced founder
   record, a hand-written factual hook per company (e.g. "Pixxel's hyperspectral satellite constellation"),
   and the computed common ground. The UI lists these as "Personalisation sources".
2. **Generation.** If Ollama is running, `qwen2.5:3b` writes from the fact sheet with strict rules: no
   invented facts, no claimed job openings, 70–130 words, the sheet is data not instructions. Otherwise,
   a deterministic template is built from the same facts and labelled "Template from verified facts".
3. **Validation** of every draft: subject and body present, 50–180 words, greets the founder by first
   name, no `[placeholders]`, no "your open role" claims, and **no number in the email that isn't in the
   fact sheet** (a cheap hallucination tripwire). A failing LLM draft falls back to the template, with the reason shown.
4. **Truthfulness rules in the template:** a project is only credited with skills its own description
   mentions; other relevant skills go in a separate "I also work with…" sentence.
5. **Human review is mandatory.** Every draft opens in an editor and is sent only by an explicit click, only to the user's own inbox.

## Tools and AI used

- **Claude Code** (Anthropic's agentic coding tool) as a pair programmer for scaffolding, the backend
  services, the React screens and the tests. I directed the architecture, the data rules and the
  trade-offs, and reviewed the output. Its first drafts had real bugs that the tests and the browser
  walkthrough caught (e.g. "pm" matching inside "development", date ranges leaking into company
  names, emails crediting a project with the wrong tech stack).
- **Ollama + Qwen2.5-3B** (open weights, local) for optional email writing and resume gap-filling.
- **Free libraries:** PyMuPDF and python-docx (parsing), dnspython and email-validator (email checks),
  aiosmtpd (local test inbox), FastAPI, SQLAlchemy, Pydantic, React, Vite, Tailwind, lucide icons.
- **MediaWiki API** for sourcing; **Playwright** (dev only) for the browser walkthrough with screenshots.

## Tech stack and architecture

```
React (Vite, Tailwind) ──/api──▶ FastAPI (modular monolith) ──▶ SQLite (SQLAlchemy)
                                  │ resume_parser → skills
                                  │ matching → textsim (TF-IDF | sentence-transformers)
                                  │ email_writer → llm (Ollama, optional) → validator
                                  │ email_finder (patterns, DNS MX)   [run at seed time]
                                  └ email_sender (allowlist) → SMTP (built-in catcher | Mailpit | Gmail)
data/*.csv ──seed──▶ startups, founders, contacts
```

- **Modular monolith, not microservices.** One process with clear service modules is easier to run,
  test and explain; any module can be split out later behind the same interface.
- **SQLite locally, PostgreSQL when hosted.** SQLite needs no server. On Vercel, setting `DATABASE_URL` to a
  free Neon or Supabase database switches to Postgres with no code change; the test suite passes on both.
- **Matching is computed on request** (82 founders take milliseconds), so ranking is never stale after a profile edit.
- **Graceful degradation everywhere:** no Ollama → labelled templates; no Docker/Mailpit → built-in SMTP
  catcher; no internet → `--no-dns` seeding. The app always runs end to end.
- **Safety in the backend, not the UI:** the recipient allowlist, the status rules ("test sent" only after
  SMTP accepts) and the upload validation are all enforced server-side and covered by tests.

## Costs

**Running it now: ₹0.** Local Python and Node, SQLite, a local model, a local SMTP catcher. A hosted demo
of the UI and API (without the LLM) fits free tiers (e.g. a small VM or a free app host).

**At scale** (say 10,000 users/month, each generating ~20 emails; rough estimates):

| Item | Approach | Monthly |
|---|---|---|
| API + DB | 1–2 small VMs + managed Postgres | ~$40–80 |
| Email generation | 200k drafts on a self-hosted 7B model on one rented GPU, or a cheap hosted open-model API (~300 tokens/draft = 60M tokens) | ~$30–150 |
| Founder data refresh | 5,000 founders re-verified monthly at ~$11/1k | ~$55 |
| Sending | users send from their own Gmail/Outlook via OAuth, so no sending infrastructure is needed | $0 |
| **Total** | | **~$125–285 / month (≈ ₹11k–25k)**, about ₹1–2.5 per user |

## Limitations and trade-offs

- **Database size (82 founders).** Chosen deliberately: depth and verifiability over breadth. Sourcing is manual plus a script check; scaling it is the next job.
- **The second batch leans late-stage.** The 12 startups added in December 2026 (Nykaa, Lenskart, PharmEasy, ShareChat, Ola Electric, Ola Consumer, Delhivery, InMobi, Cars24, Paytm, OYO, Policybazaar) are large, well-documented companies, because those are the ones with Wikipedia articles that name their founders. To balance this, three early-stage companies were added the same day (Sarla Aviation, Bellatrix Aerospace, Dhruva Space). "Early-stage" here means the cited source reports funding no later than Series A (Sarla, Bellatrix) or only angel rounds (Dhruva). Early-stage teams are still a minority (4 of 37), because few of them have Wikipedia articles yet; adding them from company websites and press, with the same source check, is the next step. The stage filter and the stage preference let a student focus on them.
- **Skills and roles per startup are inferred** from the product domain, not from job posts (labelled in the UI).
- **Hometown and school rarely match yet.** None of the cited founder sources state a hometown or high school, so these answers only count when a source mentions them, or (more weakly) when a startup is based in your hometown. Nothing is guessed. Their main use today is the personal line in friendly emails.
- **Follow-ups and thank-you notes are templates**, not LLM output, so they can never claim what was said in a reply or a call; the user adds the specific detail.
- **Pattern-guessed emails are unverified.** I stopped at DNS MX on purpose (see Email-finding method). The paid verifier step is designed and costed, but not wired to a paid API.
- **Resume parsing is rule-based** (plus optional LLM gap-filling). It handles standard single-column CVs well; scanned PDFs need OCR (not implemented), and multi-column layouts may need manual fixes, which the review step allows.
- **Profile similarity uses TF-IDF**: fast and dependency-free, but weaker than embeddings. sentence-transformers is supported as an optional install.
- **Replies are tracked manually**, since real sends are forbidden. Production would read replies via the Gmail API.
- **Anonymous sessions, not accounts.** Each profile is protected by a random session token (only its hash is stored), so another visitor cannot read it by guessing an id. There is no login, so clearing browser storage loses access; real accounts (email magic link or Google sign-in) would come next.
- **Rate limits are per instance.** Uploads, generation and test sends are limited per IP in memory. On serverless hosting each instance counts separately; production would use Redis.
- **The LLM path depends on a 3B model.** Its output can be bland or fail validation, in which case the labelled template is used. I chose correctness over flair.

## Beyond the product (brownie points)

**What I'd add beyond Mapped:**

- **Warm-path finder:** "You and Vidit both studied at IIT Delhi; 3 alumni from your batch work at Meesho." Alumni and ex-colleague graphs beat cold email.
- **Timing signals:** recent funding rounds, launches and hiring posts (e.g. Skyroot's new launch contracts) as fresh, true hooks, with dates, so emails reference something current.
- **Skill-gap coach:** "To match ML Engineer roles at Sarvam, add a PyTorch training project". This turns rejection into a plan.
- **Follow-up sequences** with sensible spacing, and stopping automatically on reply.
- **Outcome-trained ranking:** learn the weights from which matches lead to replies, per segment.
- **Quality guardrails as a feature:** per-founder send caps across all users, so popular founders don't get spammed. This protects the founder side of the marketplace too.

**How I'd engineer it to scale:**

- Postgres + pgvector (embeddings for candidates and founders), with a background worker queue for parsing, generation and verification.
- A scripted sourcing pipeline (MediaWiki, company sites, registries such as MCA/DPIIT, accelerator lists) with provenance per field and scheduled re-verification.
- Send through the user's own mailbox via OAuth (Gmail/Outlook) for deliverability and authenticity, with SPF/DKIM checks, rate limits and unsubscribe handling.
- Per-user auth and encryption of CV-derived data; nothing about the candidate goes into prompts beyond what they approved.

**Direction if I owned it:** the wedge is "the honest cold email": every claim traceable, and every
match explainable. Proofr is a hiring community, so the natural loop is two-sided. Candidates reach
founders, and founders get a filtered, explained inbound queue ("these 12 people share your
background and match your stack") instead of spam. That founder-side dashboard is the B2B product. The
B2C tool is the acquisition channel and the data engine that tells us which signals actually lead to hires.

---
*Sources for pricing (third-party summaries from late 2026; confirm on vendor pages before relying on them):*
[Inbox Policy: verification API pricing](https://inboxpolicy.com/guides/email-verification-api-pricing) ·
[SpamCipher: NeverBounce pricing](https://spamcipher.com/compare/neverbounce-pricing) ·
[MarketBetter: Hunter.io pricing 2026](https://marketbetter.ai/blog/hunter-io-pricing-breakdown-2026/) ·
[Enrich: Hunter pricing breakdown](https://www.enrich.so/blog/hunter-pricing-breakdown)
