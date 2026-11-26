// Run with: node --test tests/js/*.mjs  (in a container; see AGENTS.md)
// The two dictionaries have the same keys and placeholders, every key the code uses exists, and the
// language helpers say dates and plurals the way each language does.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import en from "../../static/i18n/en.js";
import fi from "../../static/i18n/fi.js";
import * as i18n from "../../static/i18n.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");

// Keys the pages build at run time from these lists (statuses, page ids...)
const DYNAMIC = {
  status: ["Saved", "Shortlisted", "Applied", "Interview", "Offer", "Rejected", "Not a fit"],
  page: ["home", "jobs", "myjobs", "shortlist", "tracker", "prepare", "draft", "cvs", "account", "study"],
  nav: ["home", "discover", "myjobs", "applications", "cv", "applications.short"],
  "prefs.theme": ["system", "light", "dark"],
  finnish: ["required", "preferred", "not_needed", "unclear"],
  "finnish.method": ["llm", "baseline_v1", "mock"],
  fit: ["strong", "possible", "stretch", "weak"],
  "fit.method": ["llm", "rules"],
  lang: ["en", "fi", "sv"],
  "dash.bar": ["saved", "applied", "interview"],
  "jobs.sort": ["deadline", "match", "posted", "category"],
  "account.level": ["none", "basic", "intermediate", "fluent"],
  "prepare.writer": ["llm", "mock", "copy"],
  "prepare.profile": ["available_from", "hours", "locations", "permit", "licences"],
  "prepare.tab": ["letter", "cv", "email"],
  "cv.field": ["full_name", "email", "phone", "location", "target_role", "summary", "education", "experience", "skills",
    "projects", "hobbies", "certifications", "languages", "links"],
  "tracker.empty": ["Saved", "Shortlisted", "Applied", "Interview", "Offer", "Rejected", "Not a fit"],
};

function filesUnder(dir, ext) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? (e.name === "i18n" ? [] : filesUnder(p, ext)) : p.endsWith(ext) ? [p] : [];
  });
}

// Literal keys in t("...") calls (both arms of a ?: too) and data-i18n attributes; comments are skipped
function keysInCode() {
  const keys = new Set();
  for (const file of filesUnder(path.join(ROOT, "static"), ".js")) {
    const code = fs.readFileSync(file, "utf8").split("\n").filter(line => !line.trim().startsWith("//")).join("\n");
    for (const call of code.matchAll(/\bt\(([^()]*?)(?:,|\))/g))
      for (const m of call[1].matchAll(/"([a-z][\w]*\.[\w.]+)"/g)) keys.add(m[1]);
  }
  for (const file of [...filesUnder(path.join(ROOT, "static"), ".html"), path.join(ROOT, "public.py")])
    for (const m of fs.readFileSync(file, "utf8").matchAll(/data-i18n(?:-label)?="([\w.]+)"/g)) keys.add(m[1]);
  for (const [prefix, names] of Object.entries(DYNAMIC)) for (const n of names) keys.add(`${prefix}.${n}`);
  return keys;
}

const placeholders = value => [...JSON.stringify(value).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

test("English and Finnish have the same keys", () => {
  const missingInFi = Object.keys(en).filter(k => !(k in fi));
  const extraInFi = Object.keys(fi).filter(k => !(k in en));
  assert.deepEqual(missingInFi, [], "keys missing from fi.js");
  assert.deepEqual(extraInFi, [], "keys in fi.js that en.js doesn't have");
});

test("each Finnish string uses the same placeholders and plural forms as the English one", () => {
  for (const key of Object.keys(en)) {
    assert.deepEqual([...new Set(placeholders(fi[key]))], [...new Set(placeholders(en[key]))], key);
    assert.equal(typeof fi[key], typeof en[key], `${key}: one is a plural, the other isn't`);
    if (typeof en[key] === "object") assert.ok("one" in fi[key] && "other" in fi[key], key);
  }
});

test("every key the code uses is in the dictionaries", () => {
  const missing = [...keysInCode()].filter(k => !(k in en)).sort();
  assert.deepEqual(missing, []);
});

test("every server message code has words in both languages", () => {
  const catalogue = fs.readFileSync(path.join(ROOT, "messages.py"), "utf8");
  const codes = [...catalogue.matchAll(/^\s+\("([a-z_]+\.[a-z_]+)", "/gm)].map(m => m[1]);
  assert.ok(codes.length > 100);
  for (const code of codes) {
    assert.ok(`errors.${code}` in en, `errors.${code} missing from en.js`);
    assert.ok(`errors.${code}` in fi, `errors.${code} missing from fi.js`);
  }
});

test("plurals and dates in each language", () => {
  i18n.setLanguage("fi");
  assert.equal(i18n.t("study.jobs", { count: 1 }), "1 työpaikka");
  assert.equal(i18n.t("study.jobs", { count: 3 }), "3 työpaikkaa");
  assert.equal(i18n.whenText(0), "tänään");
  assert.equal(i18n.whenText(1), "huomenna");
  const friday = new Date(2026, 11, 4);                      // a Friday
  assert.equal(i18n.whenText(3, friday), "perjantaina");
  assert.equal(i18n.t("tracker.chip.closes", { when: i18n.whenText(3, friday) }), "Päättyy perjantaina");
  assert.equal(i18n.shortDate(new Date(2026, 11, 15)), "15.12.");
  i18n.setLanguage("en");
  assert.equal(i18n.t("study.jobs", { count: 1 }), "1 job");
  assert.equal(i18n.t("study.jobs", { count: 3 }), "3 jobs");
  assert.equal(i18n.whenText(1), "tomorrow");
  assert.equal(i18n.t("tracker.chip.closes", { when: i18n.whenText(3, friday) }), "Closes Friday");
  assert.equal(i18n.t("errors.link.rate", { limit: 60 }), "You've read 60 links in the last hour. Paste the details instead, or try again later.");
});
