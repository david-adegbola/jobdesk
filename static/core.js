// Jobpult front end core: a small hash router and shared page helpers.
import { createCache, createNavigator } from "./nav.js";
import { h } from "./dom.js";
import { has, lang, onLanguageChange, setLanguage, t } from "./i18n.js";
import { compactToggles, placeToggles } from "./prefs-ui.js";
import { store } from "./storage.js";
import { currentTheme, onThemeChange, setTheme } from "./theme.js";

export { h } from "./dom.js";
export { store } from "./storage.js";

const navigation = createNavigator();
const cache = createCache();
let pageSignal = null;          // aborts the current page's reads when the member moves to another page

// A server error in the interface language: the server sends a stable code (messages.py) and the English
// text; a code we have words for is shown in the current language, anything else in English.
export function errorText(data, status) {
  if (data?.code && data.code !== "unknown" && has(`errors.${data.code}`)) return t(`errors.${data.code}`, data.vars || {});
  if (status >= 500) return t("errors.server");          // never a bare status code or a stack trace
  return data?.error || data?.message || t("errors.requestFailed", { status });
}

// GET reads belong to the page that made them (they stop when it's left); the list endpoints pages load on
// arrival come from a 20-second cache. Anything else (a save, a delete) is never aborted and empties the cache.
export async function api(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const isRead = method === "GET";
  if (isRead && cache.cacheable(path) && !options.fresh) {
    const hit = cache.get(path);
    if (hit !== undefined) return hit;
  }
  if (!isRead) cache.clear();
  const { fresh, ...rest } = options;
  const opts = { ...rest, headers: { "Content-Type": "application/json", "Accept-Language": lang(), ...(options.headers || {}) } };
  if (isRead && !opts.signal && pageSignal) opts.signal = pageSignal;
  if (opts.body && typeof opts.body !== "string") opts.body = JSON.stringify(opts.body);
  let res;
  try { res = await fetch(path, opts); }
  catch (error) {                        // offline or the server is down: the browser's own words are no help
    if (error.name === "AbortError") throw error;
    throw Object.assign(new Error(t("errors.network")), { code: "network" });
  }
  let data;
  try { data = await res.json(); }
  catch { throw Object.assign(new Error(t(res.status >= 500 ? "errors.server" : "errors.unexpected", { status: res.status })), { code: "server" }); }
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/api/auth/")) {
      currentUser = null;
      state = null;
      mountNav();
      renderLogin(document.getElementById("page"));
    }
    const error = new Error(errorText(data, res.status));
    error.code = data.code || "";
    throw error;
  }
  if (isRead && cache.cacheable(path)) cache.set(path, data);
  if (!isRead) cache.clear();          // again after the change, in case a read finished in between
  return data;
}

// retry: for an error that may pass (a lost connection, a server hiccup), a "Try again" button that runs it
export function message(text, isError, retry) {
  const box = h("p", { class: "msg" + (isError ? " err" : ""), role: isError ? "alert" : "status" }, text);
  if (retry) box.append(" ", h("button", { type: "button", class: "secondary small msg-retry",
    onclick: () => { box.remove(); retry(); } }, t("errors.retry")));
  return box;
}

// An error about one field goes under that field: marked invalid, read out with it, and focused, so the member
// sees which box to fix. fields maps an error code to its input (or a function that finds it); any other error
// goes into feedback at the top as before. The note goes away as soon as the member edits the field.
let fieldErrorIds = 0;
export function clearFieldErrors(form) {
  for (const note of form.querySelectorAll(".field-error")) note.remove();
  for (const input of form.querySelectorAll("[aria-invalid]")) {
    input.removeAttribute("aria-invalid");
    const before = input.dataset.describedBefore;
    if (before) input.setAttribute("aria-describedby", before); else input.removeAttribute("aria-describedby");
    delete input.dataset.describedBefore;
  }
}
export function showFormError(form, feedback, error, fields = {}) {
  clearFieldErrors(form);
  const found = fields[error.code];
  const input = typeof found === "function" ? found() : found;
  if (!input) { feedback.replaceChildren(message(error.message, true)); return; }
  feedback.replaceChildren();
  const id = `field-error-${++fieldErrorIds}`;
  input.dataset.describedBefore = input.getAttribute("aria-describedby") || "";
  input.setAttribute("aria-describedby", `${input.dataset.describedBefore} ${id}`.trim());
  input.setAttribute("aria-invalid", "true");
  // Inside the field's own box, so a grid of fields keeps it under the right one. aria-hidden keeps it out of
  // the label's name; aria-describedby still reads it when focus lands on the field (no double reading).
  input.after(h("span", { class: "field-error", id, "aria-hidden": "true" }, error.message));
  input.focus();
  input.addEventListener("input", () => clearFieldErrors(form), { once: true });
}

export const today = () => new Date().toISOString().slice(0, 10);

const pages = [];
export function register(page) { pages.push(page); }
export const pageTitle = page => t(`page.${page.id}`);

let state = null;
let currentUser = null;
export async function getState(refresh) {
  if (!state || refresh) state = await api("/api/state");
  return state;
}

// ---------------------------------------------------------------- language and theme on the account

// Signed in: the account's saved choice wins over this browser's once it is known. A choice made in this
// browser before the account had one is saved to the account, so it follows the member.
function adoptAccountPreferences(user) {
  if (!user) return;
  const saved = {};
  if (user.language) { if (user.language !== lang()) setLanguage(user.language, { local: true }); }
  else if (store("language")) saved.language = lang();
  if (user.theme) { if (user.theme !== currentTheme()) setTheme(user.theme, { local: true }); }
  else if (store("theme")) saved.theme = currentTheme();
  if (Object.keys(saved).length) api("/api/account/display", { method: "POST", body: saved }).catch(() => {});
}

onThemeChange((theme, { local }) => {
  if (currentUser && !local) api("/api/account/display", { method: "POST", body: { theme } }).catch(() => {});
  if (!currentUser) {                           // the signed-out theme button shows the other icon now
    for (const old of document.querySelectorAll(".public-prefs")) placeToggles(old);
  }
});
let ready = false;          // false while starting or signing in: the first draw already uses the new language
onLanguageChange((language, { local }) => {
  if (currentUser && !local) api("/api/account/display", { method: "POST", body: { language } }).catch(() => {});
  if (ready) rerender();
});

// Draw the current page again in the new language, where the member was: same address (open drawers and
// filters live there), same scroll position, focus back on the control they used.
async function rerender() {
  const y = window.scrollY;
  const active = document.activeElement;
  const focusKey = active?.name && active.value ? `input[name="${active.name}"][value="${active.value}"]`
    : active?.closest?.(".lang-toggle") ? `.lang-toggle button[lang="${active.getAttribute("lang")}"]` : null;
  cache.clear();
  state = null;
  await mountNav();
  await show(false);
  window.scrollTo(0, y);
  // the first visible match: the signed-out header's copy of the toggles is hidden on the sign-in page
  if (focusKey) [...document.querySelectorAll(focusKey)].find(el => el.getClientRects().length)?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- signing in

function renderLogin(main) {
  document.body.classList.add("login-state");
  document.title = `${t("auth.signIn.title")} · Jobpult`;
  const feedback = h("div", { "aria-live": "polite" });
  let signup = false;
  let authConfig = { open_signup: true, dev_email: false, invite_login: false };
  const card = h("section", { class: "auth-card" });

  function draw() {
    const inviteMode = Boolean(authConfig.invite_login);
    const form = h("form", { class: "auth-form", onsubmit: async event => {
      event.preventDefault();
      const body = { ...Object.fromEntries(new FormData(form).entries()), language: lang() };
      const button = form.querySelector("button[type=submit]");
      button.disabled = true;
      feedback.replaceChildren();
      try {
        if (inviteMode) {
          const result = await api("/api/auth/invite", { method: "POST", body });
          if (result.needs_code) return askForCode(main, result.ticket);
          await signedIn(result.user);
          return;
        }
        const result = await api("/api/auth/link", { method: "POST", body });
        form.replaceWith(h("div", null,
          message(errorText(result)),
          authConfig.dev_email ? h("p", { class: "muted small" }, t("auth.devEmail")) : "",
          h("button", { type: "button", class: "secondary", onclick: () => draw() }, t("auth.useAnother"))));
      } catch (error) {
        const field = name => () => form.querySelector(`[name="${name}"]`);
        showFormError(form, feedback, error, { "auth.email_needed": field("email"), "auth.email_invalid": field("email"),
          "auth.account_exists": field("email"), "auth.name_needed": field("name"), "auth.invite_invalid": field("invite") });
        button.disabled = false;
      }
    } },
      signup ? h("label", { class: "field" }, t("auth.name"),
        h("input", { name: "name", autocomplete: "name", required: true, maxlength: 100 })) : "",
      h("label", { class: "field" }, t("auth.email"),
        h("input", { name: "email", type: "email", autocomplete: "email", required: true, maxlength: 254 })),
      (inviteMode || (signup && !authConfig.open_signup)) ? h("label", { class: "field" }, t("auth.invite"),
        h("input", { name: "invite", autocomplete: "off", required: true, maxlength: 128 })) : "",
      h("button", { type: "submit" }, inviteMode
        ? (signup ? t("auth.create.submit") : t("auth.signIn.submit"))
        : (signup ? t("auth.sendCreate") : t("auth.sendSignIn"))));
    // The card is redrawn when the sign-up settings arrive: keep the same toggles, and focus on them
    const current = card.querySelector(".public-prefs") || toggles;      // the theme button may have redrawn them
    const focused = current.contains(document.activeElement) ? document.activeElement : null;
    card.replaceChildren(
      current,                        // the header is hidden on this page, so language and theme sit here
      h("p", { class: "eyebrow" }, t("auth.eyebrow")),
      h("h1", null, signup ? t("auth.create.title") : t("auth.signIn.title")),
      h("p", { class: "muted" }, inviteMode
        ? (signup ? t("auth.create.ledeInvite") : t("auth.signIn.ledeInvite"))
        : (signup ? t("auth.create.lede") : t("auth.signIn.lede"))),
      feedback, form,
      h("button", { class: "secondary auth-switch", type: "button", onclick: () => {
        signup = !signup;
        feedback.replaceChildren();
        draw();
        card.querySelector("input")?.focus();
      } },
        signup ? t("auth.toSignIn") : t("auth.toCreate")),
      h("p", { class: "muted small" }, h("a", { href: "/jobs" }, t("auth.browse")),
        " · ", h("a", { href: "/employers.html" }, t("auth.postJob")), " · ", h("a", { href: "/privacy" }, t("auth.privacy"))));
    focused?.focus();
  }
  const toggles = compactToggles();
  draw();
  const logo = h("span", { class: "brand" },
    h("img", { src: "/static/brand/jobpult-mark.svg", width: 48, height: 48, alt: "" }), h("span", null, "jobpult"));
  const art = h("section", { class: "login-art", "aria-label": "Jobpult" }, logo,
    h("div", { class: "login-words" },
      h("h2", null, t("brand.tagline.1"), h("span", { class: "serif" }, t("brand.tagline.2"))),
      h("p", { class: "login-support" }, t("brand.support"))),
    h("div", { class: "login-shapes", "aria-hidden": "true" }, h("span"), h("span"), h("span"), h("span")));
  main.replaceChildren(art, card);
  api("/api/auth/config").then(c => { authConfig = c; draw(); }).catch(() => {});
}

// The page a magic link opens: #/auth?token=... The token is posted (not sent in a GET), so email
// security scanners that open links can't use them up.
async function openMagicLink(main) {
  const token = new URLSearchParams(location.hash.split("?")[1] || "").get("token");
  history.replaceState(null, "", location.pathname + "#/home");     // the token never stays in the address bar
  main.replaceChildren(h("p", { class: "muted", role: "status" }, t("auth.signingIn")));
  try {
    const result = await api("/api/auth/verify", { method: "POST", body: { token } });
    if (result.needs_code) return askForCode(main, result.ticket);
    await signedIn(result.user);
  } catch (error) {
    renderLogin(main);
    main.prepend(message(error.message, true));
  }
}

async function signedIn(user) {
  currentUser = user;
  state = null;
  document.body.classList.remove("login-state");
  ready = false;
  adoptAccountPreferences(user);
  ready = true;
  await mountNav();
  await show();
}

// Administrators: after the link, the six-digit code from their authenticator app
function askForCode(main, ticket) {
  document.body.classList.add("login-state");
  document.title = `${t("auth.code.title")} · Jobpult`;
  const feedback = h("div", { "aria-live": "polite" });
  const input = h("input", { name: "code", id: "totp-code", inputmode: "numeric", autocomplete: "one-time-code",
    pattern: "[0-9]{6}", maxlength: 6, required: true, "aria-describedby": "totp-help" });
  const form = h("form", { class: "auth-form", onsubmit: async event => {
    event.preventDefault();
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    feedback.replaceChildren();
    try {
      const result = await api("/api/auth/code", { method: "POST", body: { ticket, code: input.value.trim() } });
      await signedIn(result.user);
    } catch (error) {
      showFormError(form, feedback, error, { "auth.code_wrong": input, "auth.code_needed": input });
      button.disabled = false;
      input.select();
      if (["auth.code_expired", "auth.code_attempts"].includes(error.code)) {      // a new link is needed
        form.replaceWith(h("button", { type: "button", class: "secondary", onclick: () => renderLogin(main) }, t("auth.code.newLink")));
      }
    }
  } },
    h("label", { class: "field", for: "totp-code" }, t("auth.code.label"), input),
    h("button", { type: "submit" }, t("auth.code.submit")));
  main.replaceChildren(h("section", { class: "auth-card" },
    h("h1", null, t("auth.code.title")),
    h("p", { class: "muted", id: "totp-help" }, t("auth.code.help")),
    feedback, form));
  input.focus();
}

// ---------------------------------------------------------------- navigation

// A page may name the career fields it belongs to (page.fields, e.g. ["forestry"]).
// It is then shown only to members who chose one of those fields; other pages are shown to everyone.
let userFields = [];
const canSeePage = page => (!page.adminOnly || currentUser?.is_admin)
  && (!page.fields || page.fields.some(field => userFields.includes(field)));
const visiblePages = () => pages.filter(page => !page.hidden && canSeePage(page));

// The menu shows sections; a section with several pages gets a row of tabs under the header (#subnav).
// Profile is reached from the avatar, not the menu. A page in no section is listed under Profile.
const ICON = {
  home: '<path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z"/>',
  discover: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  myjobs: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  applications: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>',
  cv: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/>',
};
const SECTIONS = [
  { id: "home", pages: ["home"] },
  { id: "discover", pages: ["jobs"] },
  { id: "myjobs", pages: ["myjobs", "companies", "shortlist"] },
  { id: "applications", short: true, pages: ["tracker", "prepare", "draft"] },
  { id: "cv", pages: ["cvs", "cvstudio"] },
  { id: "profile", pages: ["account", "study"], avatar: true },
];
const sectionOf = id => SECTIONS.find(s => s.pages.includes(id)) || SECTIONS.find(s => s.id === "profile");
const sectionPages = section => visiblePages().filter(p => sectionOf(p.id) === section)
  .sort((a, b) => (section.pages.indexOf(a.id) + 1 || 99) - (section.pages.indexOf(b.id) + 1 || 99));

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [k, v] of Object.entries({ width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
    "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(k, v);
  svg.innerHTML = ICON[name] || "";
  return svg;
}

function initials(user) {
  const words = String(user?.name || user?.email || "?").split(/[\s@._-]+/).filter(Boolean);
  return words.slice(0, 2).map(w => w[0].toUpperCase()).join("") || "?";
}

// The static header text that isn't drawn by a page (index.html): kept in the current language
function translateShell() {
  document.querySelector(".skip-link")?.replaceChildren(t("shell.skip"));
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("shell.description"));
  document.querySelector('link[rel="manifest"]')?.setAttribute("href",
    lang() === "fi" ? "/static/manifest.fi.webmanifest" : "/static/manifest.webmanifest");
  document.querySelector(".brand")?.setAttribute("aria-label", t("shell.home"));
  document.getElementById("nav")?.setAttribute("aria-label", t("shell.sections"));
  document.getElementById("subnav")?.setAttribute("aria-label", t("shell.subnav"));
}

export async function mountNav() {
  const nav = document.getElementById("nav");
  const actions = document.getElementById("top-actions");
  translateShell();
  nav.replaceChildren();
  actions.replaceChildren();
  document.getElementById("subnav").hidden = true;
  if (!currentUser) {
    actions.append(compactToggles());           // signed out: language and theme in the header
    return;
  }
  userFields = (await getState()).user_fields || [];
  for (const section of SECTIONS) {
    const first = sectionPages(section)[0];
    if (!first || section.avatar) continue;
    const label = h("span", null, t(`nav.${section.id}`));
    if (section.short) label.dataset.short = t(`nav.${section.id}.short`);
    nav.append(h("a", { href: `#/${first.id}`, "data-section": section.id }, icon(section.id), label));
  }
  if (visiblePages().some(p => p.id === "myjobs")) actions.append(h("a", { class: "btn accent", href: "#/myjobs" }, t("nav.addJob")));
  const profileFirst = sectionPages(SECTIONS.find(s => s.avatar))[0];
  if (profileFirst) actions.append(h("a", { class: "avatar", href: `#/${profileFirst.id}`, "data-section": "profile",
    "aria-label": t("nav.profile", { name: currentUser.name || currentUser.email || t("nav.you") }) }, initials(currentUser)));
}

function markCurrent(page) {
  const section = sectionOf(page.id);
  for (const link of document.querySelectorAll("#nav a, #top-actions .avatar")) {
    if (link.dataset.section === section.id) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const subnav = document.getElementById("subnav");
  const siblings = sectionPages(section);
  subnav.hidden = siblings.length < 2;
  subnav.replaceChildren(...(siblings.length < 2 ? [] : siblings.map(p =>
    h("a", { href: `#/${p.id}`, "aria-current": p.id === page.id ? "page" : null }, pageTitle(p)))));
}

async function show(focusMain = false) {
  const main = document.getElementById("page");
  if (location.hash.startsWith("#/auth")) return openMagicLink(main);
  if (!currentUser) {
    renderLogin(main);
    if (focusMain) main.focus();
    return;
  }
  let id = (location.hash.match(/^#\/([\w-]+)/) || [])[1] || "home";
  const st = await getState();
  if (st.onboarding?.needed && id !== "onboarding") {
    history.replaceState(null, "", location.pathname + "#/onboarding");
    id = "onboarding";
  }
  const shown = visiblePages();
  const page = pages.find(candidate => candidate.id === id && canSeePage(candidate)) || shown[0];
  if (!page) return;
  document.body.classList.toggle("onboarding-state", page.id === "onboarding");
  // The new page is drawn into its own (hidden) container, so content from the page just left can never
  // land in it: that page's reads are aborted, and anything it still draws goes into a discarded container.
  const ticket = navigation.begin();
  pageSignal = ticket.signal;
  if (!page.hidden) markCurrent(page);
  document.title = `${pageTitle(page)} · Jobpult`;
  const view = h("div", { class: "page-view", hidden: true });
  const skeleton = h("div", { class: "page-skeleton", role: "status", "aria-label": t("shell.loading"), hidden: true },
    h("span"), h("span"), h("span"));
  const showSkeleton = setTimeout(() => { skeleton.hidden = false; }, 150);    // no flash for fast pages
  main.replaceChildren(skeleton, view);
  try { await page.render(view, location.hash.split("?")[1] || ""); }
  catch (error) {
    if (!ticket.current || error.name === "AbortError") return;
    view.append(message(error.message, true, () => show()));
  } finally { clearTimeout(showSkeleton); }
  if (!ticket.current) return;
  skeleton.remove();
  view.hidden = false;
  if (focusMain) main.focus();
}

export async function start() {
  document.documentElement.lang = lang();
  try {
    currentUser = (await api("/api/auth/me")).user;
    document.body.classList.toggle("login-state", !currentUser);
    adoptAccountPreferences(currentUser);
    await mountNav();
  } catch (error) {
    renderLogin(document.getElementById("page"));
    document.getElementById("page").prepend(message(error.message, true));
  }
  window.addEventListener("hashchange", () => show(true));
  ready = true;
  await show();
}
