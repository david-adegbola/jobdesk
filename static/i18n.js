// The interface language: English or Suomi. Our own words only. Job ads, the quoted sentence in the Finnish
// verdict, company names and the member's own CVs and letters always stay as written ("Show text in English"
// in translate.js is a separate, on-device translation of ad text).
//
//   t("tracker.stack.saved")                      a string from static/i18n/en.js or fi.js
//   t("tracker.count", { count: 3 })              plurals: { one: "...", other: "..." } picked by Intl.PluralRules
//   t("dash.closes", { what: "Metso", when })     {name} placeholders; numbers are formatted for the language
import en from "./i18n/en.js";
import fi from "./i18n/fi.js";
import { store } from "./storage.js";

// Always shown in their own language, whatever the interface language is
export const LANGUAGES = [["en", "English"], ["fi", "Suomi"]];
const DICTS = { en, fi };
const LOCALE = { en: "en-GB", fi: "fi-FI" };
const listeners = new Set();

function initial() {
  const saved = store("language");
  if (saved === "en" || saved === "fi") return saved;
  const device = (typeof navigator !== "undefined" && navigator.language) || "";
  return /^fi\b/i.test(device) ? "fi" : "en";
}
let current = initial();

export const lang = () => current;
export const locale = () => LOCALE[current];
export const langIndex = () => (current === "fi" ? 1 : 0);      // for the [English, Finnish] pairs in labels.js

// local: true when the choice came from the account (don't send it back)
export function setLanguage(code, { local = false } = {}) {
  if (!DICTS[code]) return;
  const changed = code !== current;
  current = code;
  store("language", code);
  if (typeof document !== "undefined") document.documentElement.lang = code;
  if (changed) for (const fn of listeners) fn(code, { local });
}
export const onLanguageChange = fn => listeners.add(fn);

export const has = key => Object.prototype.hasOwnProperty.call(DICTS.en, key);

export function t(key, vars = {}) {
  let entry = DICTS[current][key];
  if (entry === undefined) entry = DICTS.en[key];
  if (entry === undefined) return key;              // tests/js/i18n.test.mjs keeps this from happening
  if (typeof entry === "object") {
    const form = new Intl.PluralRules(locale()).select(Number(vars.count ?? 0));
    entry = entry[form] ?? entry.other;
  }
  return entry.replace(/\{(\w+)\}/g, (whole, name) => {
    if (!(name in vars)) return whole;
    const value = vars[name];
    return typeof value === "number" ? formatNumber(value) : String(value);
  });
}

// The value of one of two forms the server sends: label_en / label_fi, en / fi
export const pick = (obj, base) => (current === "fi" && obj?.[`${base}fi`]) || obj?.[`${base}en`] || "";

// ---------------------------------------------------------------- numbers and dates

export const formatNumber = (n, options) => new Intl.NumberFormat(locale(), options).format(n);

export function parseDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}

export function daysUntil(iso) {
  const day = iso instanceof Date ? iso : parseDay(iso);
  if (!day) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((day - today) / 86400000);
}

const fmt = options => new Intl.DateTimeFormat(locale(), options);

// "Friday 5 December" / "perjantai 5. joulukuuta"
export const longDate = d => fmt({ weekday: "long", day: "numeric", month: "long" }).format(d);
// "5 December" / "5. joulukuuta"
export const dayMonth = d => fmt({ day: "numeric", month: "long" }).format(d);
// "5 Dec" / "5.12."
export const shortDate = d => current === "fi" ? `${d.getDate()}.${d.getMonth() + 1}.` : fmt({ day: "numeric", month: "short" }).format(d);
// "5 Dec 2026" / "5.12.2026"
export const fullDate = d => fmt({ day: "numeric", month: current === "fi" ? "numeric" : "short", year: "numeric" }).format(d);
// "Dec" / "jouluk." for a calendar tile
export const monthShort = d => fmt({ month: "short" }).format(d).replace(/\.$/, "");
// "25 Nov 2026, 14:05" / "25.11.2026 klo 14.05" from "2026-11-25T14:05:00"
export const dateTime = iso => {
  const d = new Date(String(iso || "").replace(" ", "T"));
  return isNaN(d) ? String(iso || "") : fmt({ dateStyle: "medium", timeStyle: "short" }).format(d);
};

// The weekday "on Friday" in each language: "Friday" / "perjantaina" (Finnish essive: the weekday + "na")
function weekdayOn(d) {
  const day = fmt({ weekday: "long" }).format(d);
  return current === "fi" ? `${day}na` : day;
}

// When something happens, relative to today: "today", "tomorrow", "Friday", "12 December" /
// "tänään", "huomenna", "perjantaina", "12. joulukuuta". Fits "closes {when}" / "haku päättyy {when}".
export function whenText(days, date) {
  if (days == null) return "";
  if (days === 0 || days === 1) return new Intl.RelativeTimeFormat(locale(), { numeric: "auto" }).format(days, "day");
  const d = date instanceof Date ? date : (parseDay(date) || new Date(Date.now() + days * 86400000));
  if (days > 1 && days < 7) return weekdayOn(d);
  return dayMonth(d);
}

// "in 3 days" / "3 päivän päästä", "3 days ago" / "3 päivää sitten"
export const relativeDays = days => new Intl.RelativeTimeFormat(locale(), { numeric: "auto" }).format(days, "day");
