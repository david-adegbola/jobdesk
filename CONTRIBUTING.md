# Contributing to Jobpult

## Principles

- **Keep dependencies at zero:** Python 3 standard library + SQLite on the backend; vanilla HTML, CSS, and ES modules on the frontend.
- **Containerized execution only:** Follow [AGENTS.md](AGENTS.md) — run tests, scripts, and browser checks inside an isolated container (e.g. `jobdesk-shots:local`), never directly on a personal host computer.
- **Accessibility (WCAG 2.1 AA):** Preserve keyboard navigation, visible focus states, ≥ 4.5:1 contrast in both light and dark modes, 360 px mobile reflow, and `prefers-reduced-motion`.

## Making Changes

1. **Branch from `main`** with a descriptive name (e.g. `fix/tracker-drawer` or `onboarding-cards`).
2. **Keep EN and FI dictionaries in sync:**
   - Every user-facing frontend string must live in both `static/i18n/en.js` and `static/i18n/fi.js` with identical keys, placeholders, and plural forms.
   - Every new server error or confirmation message shown to members must have a stable code in `messages.py` and matching `errors.<code>` entries in both dictionaries.
3. **Run the verification suite (in a container):**
   ```bash
   python3 -m unittest discover -s tests -v
   node --test tests/js/*.test.mjs
   python3 scripts/check_untranslated.py
   ```
4. **For UI changes:** Run `scripts/check_i18n_browser.mjs` in the offline `jobdesk-shots:local` container to verify 360 px overflow, contrast, and live theme/language switching.
5. **Document major changes:** Add a plain-English summary to `docs/CHANGES-EXPLAINED.md` when introducing new user-facing features or architectural changes.
