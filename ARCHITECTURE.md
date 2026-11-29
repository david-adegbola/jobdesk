# Architecture

Jobpult is intentionally built with **zero third-party runtime dependencies**: Python 3 standard library + SQLite on the server, and vanilla ES modules + CSS on the client.

## System Overview

```mermaid
flowchart LR
  Browser["Browser (Vanilla ES Modules + CSS)"] -->|HTTPS| Caddy["Caddy (TLS + Security Headers)"]
  Caddy -->|127.0.0.1:8765| Server["server.py (ThreadingHTTPServer)"]
  Server --> DB["db.py (SQLite + FTS5)"]
  Server --> Public["public.py (SSR /jobs, /job, /privacy)"]
  Server --> Tasks["tasks.py (SQLite-backed worker thread)"]
  Tasks --> Core["core/* (fit, documents, draft, finnish, llm)"]
  Server --> PDF["cv_pdf.py (Locked-down pdflatex)"]
  Timer["systemd timer (06:00 & 15:00)"] --> Scraper["scraper.py + core/importers.py"]
  Scraper --> DB
```

## Module Map

| Area | Key Files | Responsibility |
|---|---|---|
| **HTTP & Routing** | `server.py`, `config.py`, `messages.py` | Regex-routed REST API, CSRF/origin checks, rate limits, stable i18n error codes |
| **Persistence** | `db.py` | SQLite connection helpers, numbered migrations (`PRAGMA user_version`, auto-backup before migrate), FTS5 search index |
| **Authentication** | `auth.py`, `core/totp.py`, `mailer.py` | Passwordless magic links (SHA-256 hashed, 15-min TTL), `HttpOnly`/`SameSite=Strict` sessions, RFC 6238 TOTP for admins |
| **Job Ingestion** | `scraper.py`, `sources.json`, `core/importers.py`, `core/robots.py`, `core/dedupe.py`, `core/jobmeta.py`, `core/jobpage.py` | Ethical feed ingestion, `robots.txt` cache, Työmarkkinatori API adapter, rule-based metadata extraction (FI/EN/SV), deduplication, and 7-day unseen expiry |
| **Taxonomy & Search** | `taxonomy/*.json`, `core/taxonomy.py`, `core/places.py`, `search.py`, `public.py` | 18 ISCO-08 career fields, ~90 bilingual roles, Statistics Finland municipalities/regions, shared search engine for Discover and SSR public SEO pages |
| **CV & AI Grounding** | `core/llm.py`, `core/finnish.py`, `core/fit.py`, `core/draft.py`, `core/documents.py`, `core/verify.py`, `core/blockers.py`, `tasks.py` | Mock/live Claude wrapper, quote-verified Finnish checker, CV fact extraction, per-sentence grounding verifier, background SQLite task queue |
| **CV PDFs & Exports** | `cv_pdf.py`, `cv_latex.py`, `cv-templates/default/`, `ics.py`, `skills.py`, `match.py` | Escaped LaTeX PDF compilation with resource/timeout limits, cached per user; `.ics` calendar export; skill gap analysis |
| **Frontend** | `static/index.html`, `static/core.js`, `static/nav.js`, `static/i18n.js`, `static/theme.js`, `static/pages/*.js`, `static/style.css` | Hash router with navigation tickets (aborting stale reads), 20s read cache, EN/FI dictionaries, `light-dark()` theming, first-paint inline preference script |

## Key Design Invariants

1. **Multi-user isolation:** User `1` is the non-login system account (`Jobpult`) owning shared listings. CVs, applications, saved searches, and onboarding/display preferences are strictly scoped by `user_id`.
2. **Ground-truth AI verification:** Every AI-generated Finnish verdict must quote verbatim text from the ad; every AI-generated cover letter or answer sentence must cite valid CV fact IDs and pass `core/verify.py`. Names and contact details are stripped before any LLM call.
3. **Single source of truth for errors:** Server code raises plain English messages; `messages.identify()` maps them to stable codes (`errors.<code>`) translated client-side, with unit tests enforcing 100% coverage across both dictionaries.
4. **Shared `core/` package:** Modules under `core/` avoid coupling to `server.py` so they can be reused by the standalone `finnish-check` app.
