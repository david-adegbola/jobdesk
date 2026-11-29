# Security Policy

## Local Development Security

See [AGENTS.md](AGENTS.md) for the mandatory host-isolation policy: all tests, builds, scripts, and browser checks must run inside an explicitly approved, isolated container rather than directly on a personal host machine.

## Security Architecture

- **Authentication:** Passwordless sign-in via single-use emailed links (15-minute expiry, stored only as SHA-256 hashes, rate-limited per email and IP). Sessions use `HttpOnly`, `SameSite=Strict` cookies (`Secure` behind TLS).
- **Administrator 2FA:** Administrators are separate accounts (`is_admin=1`) created via `scripts/create_admin.py` and require an RFC 6238 TOTP code in addition to the magic link. Replay protection tracks `totp_last_step`.
- **CSRF & Headers:** State-changing requests verify `Origin` / `Referer` against the host. Caddy adds `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`.
- **Sandboxed LaTeX Compilation (`cv_pdf.py`):** All user fields are escaped by construction. `pdflatex` runs with `-no-shell-escape`, restricted file I/O (`openin_any=p`, `openout_any=p`), CPU/memory/file-size `rlimit` caps, and a process-group timeout.
- **Privacy & AI Boundaries:** AI features default to `mock` mode. In `live` mode, CV facts are sent only with explicit per-member opt-in (`llm_opt_in`) and never include names, emails, phone numbers, locations, or links. Fonts are self-hosted so no third party is contacted on page load.
- **Secrets:** Never commit `.env`, `private.env`, API keys, or `data/jobdesk.db`. Production secrets live only in `/srv/jobdesk/private.env` (readable by user `jobdesk`).

## Reporting a Vulnerability

If you discover a security issue in Jobpult, please do not open a public issue with exploit details. Contact the repository owner privately with reproduction steps and impact so it can be fixed before disclosure.
