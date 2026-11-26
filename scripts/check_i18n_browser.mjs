// Browser checks for the interface language and theme. Run ONLY inside the jobdesk-shots container (Firefox ESR,
// no network; see AGENTS.md), with the repository at /tmp/app and screenshots written to /out:
//   docker run --rm -i --network none --cap-drop ALL --user node -e HOME=/tmp -v "$OUT":/out jobdesk-shots:local \
//     sh -c 'mkdir -p /tmp/app && tar -xf - -C /tmp/app && node /tmp/app/scripts/check_i18n_browser.mjs' < repo.tar
// It prints a report: screenshots of the Desk, 360px overflow in Finnish, WCAG contrast in both themes, switching
// language and theme without a reload, the account's choice winning at sign-in, and the first paint.
import puppeteer from "/opt/shots/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";

const OUT = "/out", PORT = 9300, BASE = `http://127.0.0.1:${PORT}`;
const sh = cmd => execFileSync("sh", ["-c", cmd], { encoding: "utf8", env: { ...process.env, JOBDESK_DATA: "/tmp/data" } });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const report = [];
const say = line => { report.push(line); console.log(line); };

// A development database: fictional applications, and user 1 as an ordinary signed-in member
sh(`rm -rf /tmp/data && mkdir -p /tmp/data && cd /tmp/app && python3 scripts/seed_tracker.py 12 >/dev/null && python3 -c "
import db; db.init()
with db.connect() as c: c.execute(\\"UPDATE users SET name='Aino Esimerkki', email='aino@example.test', is_admin=0 WHERE id=1\\")
db.save_cv(1, 'Aino Esimerkki CV', 'en', {'full_name': 'Aino Esimerkki', 'skills': 'Python, SQL, customer service'})"`);
const TOKEN = sh(`cd /tmp/app && python3 -c "import auth; print(auth.new_session(1)[0])"`).trim();
const server = spawn("python3", ["server.py", "--no-browser"], { cwd: "/tmp/app", stdio: "ignore",
  env: { ...process.env, JOBDESK_DATA: "/tmp/data", JOBDESK_PORT: String(PORT), JOBDESK_EMAIL_BACKEND: "memory" } });
for (let i = 0; i < 100; i++) { try { await fetch(`${BASE}/api/auth/config`); break; } catch { await sleep(200); } }
// The account's saved choice wins over the browser's, so each check sets it first
const setAccount = (language, theme) => fetch(`${BASE}/api/account/display`, { method: "POST",
  headers: { Cookie: `jobdesk_session=${TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ language, theme }) });

const browser = await puppeteer.launch({ browser: "firefox", executablePath: "/usr/bin/firefox-esr", headless: true });

async function open(hash, { size = { width: 390, height: 844 }, theme = null, language = null, signedIn = true } = {}) {
  const page = await browser.newPage();
  await page.setViewport(size);
  await page.goto(`${BASE}/static/favicon.svg`);
  await page.evaluate(({ tok, theme, language, signedIn }) => {
    document.cookie = signedIn ? `jobdesk_session=${tok}; path=/` : "jobdesk_session=; path=/; max-age=0";
    theme ? localStorage.setItem("jobdesk:theme", theme) : localStorage.removeItem("jobdesk:theme");
    language ? localStorage.setItem("jobdesk:language", language) : localStorage.removeItem("jobdesk:language");
  }, { tok: TOKEN, theme, language, signedIn });
  await page.goto(`${BASE}/${hash}`, { waitUntil: "networkidle0" });
  await sleep(600);
  return page;
}

// ---- 1. Screenshots of the Desk at mobile width
for (const [lang, theme] of [["fi", "dark"], ["en", "light"]]) {
  await setAccount(lang, theme);
  const page = await open("#/home", { theme, language: lang });
  await page.screenshot({ path: `${OUT}/desk-${lang}-${theme}-390.png`, fullPage: true });
  const [htmlLang, dataTheme, brief] = await page.evaluate(() => [document.documentElement.lang, document.documentElement.dataset.theme,
    document.querySelector(".dash-brief .overline")?.textContent]);
  say(`Desk ${lang}+${theme}: <html lang=${htmlLang}> data-theme=${dataTheme}; brief heading “${brief}”`);
  await page.close();
}

// ---- 2. Every page at 360px in Finnish: anything wider than the screen?
const PAGES = ["home", "jobs", "myjobs", "shortlist", "tracker", "prepare", "draft", "cvs", "account", "study"];
await setAccount("fi", "light");
for (const id of PAGES) {
  const page = await open(`#/${id}`, { size: { width: 360, height: 780 }, theme: "light", language: "fi" });
  const wide = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (!r.width || getComputedStyle(el).position === "fixed") continue;
      if (el.closest(".scroll, .trk-stacks, .chip-row, .trk-chips-row, [hidden], .visually-hidden, .page-skeleton")) continue;
      if (r.right > 360.5 && el.children.length === 0 && (el.textContent || "").trim())
        out.push(`${el.tagName.toLowerCase()}.${[...el.classList].join(".")} “${el.textContent.trim().slice(0, 40)}” right=${Math.round(r.right)}`);
    }
    return { scroll: document.documentElement.scrollWidth, out: out.slice(0, 6) };
  });
  say(`360px fi ${id}: page width ${wide.scroll}px${wide.scroll > 360 ? " (scrolls sideways!)" : ""}${wide.out.length ? "; past the edge: " + wide.out.join("; ") : ""}`);
  if (["home", "tracker", "account"].includes(id)) await page.screenshot({ path: `${OUT}/fi-360-${id}.png`, fullPage: true });
  await page.close();
}

// ---- 3. WCAG AA contrast in both themes (text 4.5:1; focus ring 3:1)
const PAIRS = [
  ["body text", "--text-primary", "--bg-canvas", 4.5], ["body text on cards", "--text-primary", "--bg-surface", 4.5],
  ["muted text", "--text-muted", "--bg-canvas", 4.5], ["muted text on cards", "--text-muted", "--bg-surface", 4.5],
  ["secondary text", "--text-secondary", "--bg-canvas", 4.5],
  ["chip Saved", "--status-saved-fg", "--status-saved-bg", 4.5], ["chip Applied", "--status-applied-fg", "--status-applied-bg", 4.5],
  ["chip Interview", "--status-interview-fg", "--status-interview-bg", 4.5], ["chip Offer", "--status-offer-fg", "--status-offer-bg", 4.5],
  ["chip Not this time", "--status-rejected-fg", "--status-rejected-bg", 4.5],
  ["primary button", "--action-primary-text", "--action-primary", 4.5], ["accent button", "--action-accent-text", "--action-accent", 4.5],
  ["link", "--link", "--bg-canvas", 4.5], ["error text", "--text-danger", "--bg-canvas", 4.5],
  ["focus ring vs page", "--focus", "--bg-canvas", 3], ["focus ring vs card", "--focus", "--bg-surface", 3],
];
for (const theme of ["light", "dark"]) {
  await setAccount("en", theme);
  const page = await open("#/account", { size: { width: 1280, height: 800 }, theme, language: "en" });
  say(`contrast run: data-theme=${await page.evaluate(() => document.documentElement.dataset.theme)}`);
  const results = await page.evaluate(pairs => {
    const rgb = token => {
      const probe = document.createElement("span");
      probe.style.color = `var(${token})`;
      document.body.append(probe);
      const m = getComputedStyle(probe).color.match(/[\d.]+/g).map(Number);
      probe.remove();
      return m.slice(0, 3);
    };
    const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    return pairs.map(([name, fg, bg, need]) => {
      const a = lum(rgb(fg)), b = lum(rgb(bg));
      return [name, Math.round((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) * 100) / 100, need];
    });
  }, PAIRS);
  for (const [name, ratio, need] of results) say(`contrast ${theme} ${name}: ${ratio}:1 ${ratio >= need ? "pass" : `FAIL (needs ${need}:1)`}`);
  await page.close();
}

// ---- 4. Switching language and theme on the Account page, without a reload, and back again
await setAccount("en", "system");
{
  const page = await open("#/account", { size: { width: 1280, height: 900 } });
  await page.evaluate(() => { window.__marker = "same page"; window.scrollTo(0, 400); });
  await page.click('input[name="pref-language"][value="fi"]');
  await sleep(1200);
  const after = await page.evaluate(() => ({ lang: document.documentElement.lang, marker: window.__marker, y: Math.round(window.scrollY),
    title: document.title, focus: document.activeElement?.value }));
  say(`switch to Suomi: lang=${after.lang}, title “${after.title}”, no reload: ${after.marker === "same page"}, scroll ${after.y}px, focus on ${after.focus}`);
  await page.click('input[name="pref-theme"][value="dark"]');
  await sleep(400);
  say(`switch to Tumma: ${JSON.stringify(await page.evaluate(() => ({ theme: document.documentElement.dataset.theme,
    scheme: getComputedStyle(document.documentElement).colorScheme, bg: getComputedStyle(document.body).backgroundColor,
    bars: [...document.querySelectorAll('meta[name="theme-color"]')].map(m => m.content + (m.media ? ` ${m.media}` : "")) })))}`);
  await page.screenshot({ path: `${OUT}/account-fi-dark.png` });
  const saved = await (await fetch(`${BASE}/api/auth/me`, { headers: { Cookie: `jobdesk_session=${TOKEN}` } })).json();
  say(`saved on the account: language=${saved.user.language}, theme=${saved.user.theme}`);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(500);
  say(`after reload: ${JSON.stringify(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dataset.theme, document.title]))}`);
  await page.click('input[name="pref-language"][value="en"]'); await sleep(1000);
  await page.click('input[name="pref-theme"][value="system"]'); await sleep(400);
  say(`back to English + System: ${JSON.stringify(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dataset.theme ?? "(none)", document.title]))}`);
  await page.close();
}

// ---- 5. Signed out (keyboard), then signed in with a different local choice: the account's choice wins
await setAccount("fi", "dark");
{
  const page = await open("#/home", { signedIn: false, language: "en", theme: "light" });
  say(`signed out, this browser English + Light: ${JSON.stringify(await page.evaluate(() => [document.documentElement.lang,
    document.documentElement.dataset.theme, document.querySelector(".auth-card h1")?.textContent]))}`);
  await page.screenshot({ path: `${OUT}/signin-en-light-390.png` });
  await page.focus('.auth-card .lang-toggle button[lang="fi"]');
  await page.keyboard.press("Enter"); await sleep(800);
  say(`signed out, keyboard on FI: ${JSON.stringify(await page.evaluate(() => [document.documentElement.lang,
    document.querySelector(".auth-card h1")?.textContent, document.activeElement?.getAttribute("lang"), document.activeElement?.getAttribute("aria-pressed")]))}`);
  await page.focus(".auth-card .theme-toggle");
  await page.keyboard.press("Enter"); await sleep(400);
  say(`signed out, keyboard on the theme button: ${JSON.stringify(await page.evaluate(() => [document.documentElement.dataset.theme,
    document.activeElement?.className, document.activeElement?.getAttribute("aria-label")]))}`);
  await page.evaluate(tok => { localStorage.setItem("jobdesk:language", "en"); localStorage.setItem("jobdesk:theme", "light");
    document.cookie = `jobdesk_session=${tok}; path=/`; }, TOKEN);
  await page.reload({ waitUntil: "networkidle0" }); await sleep(1000);
  say(`signed in (account fi+dark, browser en+light): ${JSON.stringify(await page.evaluate(() =>
    [document.documentElement.lang, document.documentElement.dataset.theme, localStorage.getItem("jobdesk:language"), document.querySelector(".dash-brief .overline")?.textContent]))}`);
  await page.close();
}

// ---- 6. First paint: the stored theme is on <html> before any stylesheet or module runs
{
  const html = await (await fetch(`${BASE}/`)).text();
  const scriptAt = html.indexOf("first-paint prefs"), cssAt = html.indexOf("style.css"), moduleAt = html.indexOf("app.js");
  say(`index.html order: first-paint script ${scriptAt}, stylesheet ${cssAt}, app module ${moduleAt} (script first: ${scriptAt < cssAt && scriptAt < moduleAt})`);
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(`${BASE}/static/favicon.svg`);
  await page.evaluate(() => { localStorage.setItem("jobdesk:theme", "dark"); localStorage.setItem("jobdesk:language", "fi"); });
  await page.goto(`${BASE}/jobs`, { waitUntil: "domcontentloaded" });
  say(`public /jobs at DOMContentLoaded: ${JSON.stringify(await page.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.lang,
    getComputedStyle(document.body).backgroundColor]))}`);
  await sleep(600);
  say(`public /jobs header in Finnish: ${JSON.stringify(await page.evaluate(() => [...document.querySelectorAll(".public-nav a")].map(a => a.textContent)))}`);
  await page.screenshot({ path: `${OUT}/public-jobs-fi-dark-390.png` });
  await page.goto(`${BASE}/employers.html`, { waitUntil: "networkidle0" }); await sleep(500);
  say(`employer form in Finnish: ${JSON.stringify(await page.evaluate(() => [document.querySelector("h1").textContent, document.querySelector(".employer-section legend")?.textContent]))}`);
  await page.close();
}

await browser.close();
server.kill();
fs.writeFileSync(`${OUT}/report.txt`, report.join("\n") + "\n");
