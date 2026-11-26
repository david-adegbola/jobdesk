import { api, h, register, store, message, getState, errorText } from "../core.js";
import { sourceAttrs, translateSwitch } from "../translate.js";
import { finnishLabel, methodText, feedbackControls } from "../finnish.js";
import { gettingStarted } from "../getting-started.js";
import { fitBadge, fitPanel, fitRing, fitScore, evaluate } from "../fit.js";
import { dateTime, lang, parseDay, shortDate, t, whenText } from "../i18n.js";

function places(text) {
  const p = (text || "").split(", ").filter(Boolean);
  return p.length > 3 ? h("span", { title: p.join(", ") }, p.slice(0, 3).join(", ") + ` ${t("jobs.placesMore", { count: p.length - 3 })}`) : p.join(", ");
}

const daysText = (d, iso) => d == null ? "" : d < 0 ? t("jobs.closed") : t("jobs.closes", { when: whenText(d, iso) });
const day = iso => { const d = parseDay(iso); return d ? shortDate(d) : iso; };

// The job type is the server's English field name ("IT", "Forestry"); show the field's name in the interface language
function categoryNamer(state) {
  const byEnglish = Object.fromEntries(state.fields.map(f => [f.category || f.label_en, f]));
  return category => (lang() === "fi" && byEnglish[category]?.label_fi) || category;
}

// What the ad says about Finnish: the label as a tag, and the quote, method and "Was this right?" in a fold-out.
// The quote is the ad's own sentence and is never translated.
function finnishInfo(j) {
  const f = j.finnish || { level: "unclear", evidence: [] };
  const [label, cls] = finnishLabel(f.level);
  const quote = (f.evidence || [])[0];
  const tag = h("span", { class: cls }, label);
  const more = h("details", { class: "job-finnish small" }, h("summary", null, t("jobs.finnish.why", { label })),
    quote ? h("p", null, h("q", sourceAttrs(j), quote.length > 220 ? quote.slice(0, 217) + "…" : quote)) : h("p", { class: "muted" }, t("jobs.finnish.notMentioned")),
    h("p", { class: "muted", title: f.explanation_en || "" }, methodText(f.method)),
    feedbackControls(f, j.id));
  return { tag, more };
}

// Sortable fields -> label key. Sort is a list of levels, most important first: [{key, dir: 1 | -1}]
const SORTABLE = ["deadline", "match", "posted", "category"];
const sortName = key => t(`jobs.sort.${key}`);
const MAX_LEVELS = 3;
const defaultView = () => ({ sort: [{ key: "deadline", dir: 1 }, { key: "match", dir: -1 }],
  posted: "", deadline: "", hideExpired: true, types: [], minMatch: 0, finnish: "" });

function loadJSON(key) {
  try { return JSON.parse(store(key) || "null"); } catch (e) { return null; }
}

function loadView() {
  const v = { ...defaultView(), ...(loadJSON("jobs.view") || {}) };
  v.sort = (Array.isArray(v.sort) ? v.sort : []).filter(s => SORTABLE.includes(s.key) && (s.dir === 1 || s.dir === -1)).slice(0, MAX_LEVELS);
  if (!Array.isArray(v.types)) v.types = [];
  return v;
}

function loadTypeOrder(jobTypes) {
  const saved = (loadJSON("jobs.typeOrder") || []).filter(x => jobTypes.includes(x));
  return [...saved, ...jobTypes.filter(x => !saved.includes(x))];
}

// null = empty (no date, no score, no type): always sorted last
function sortValue(j, key, typeOrder) {
  if (key === "posted") return j.posted || null;
  if (key === "deadline") return j.deadline || null;
  if (key === "match") return fitScore(j) || null;       // the same order as the rings show
  if (!j.category) return null;
  const i = typeOrder.indexOf(j.category);
  return i < 0 ? typeOrder.length : i;
}

function sortJobs(jobs, sort, typeOrder) {
  return [...jobs].sort((a, b) => {
    for (const { key, dir } of sort) {
      const va = sortValue(a, key, typeOrder), vb = sortValue(b, key, typeOrder);
      if (va === vb) continue;
      if (va == null) return 1;
      if (vb == null) return -1;
      return (va < vb ? -1 : 1) * dir;
    }
    return 0;
  });
}

const daysAgo = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };

// "Add a job": paste a link and Jobpult reads the ad's details for you to check, or fill them in by hand.
// prefill comes from the bookmarklet or the Home page's paste bar: {url, title, text} (text = what was selected on the page)
function addCard(state, onAdded, prefill, categoryName) {
  const f = {};
  const field = (name, label, attrs = {}) =>
    h("label", { class: "field" }, label, f[name] = h(attrs.tag || "input", { name, ...attrs, tag: null }));
  const out = h("div", { role: "status" });
  const share = h("input", { type: "checkbox" });
  const link = h("input", { type: "url", name: "link", placeholder: t("jobs.add.placeholder"), required: true,
    "aria-label": t("jobs.add.linkLabel"), style: "flex: 1 1 24rem; min-width: 0" });
  const readBtn = h("button", { type: "submit" }, t("jobs.add.read"));
  const details = h("form", { class: "grid", hidden: true, onsubmit: save },
    field("url", t("jobs.add.url"), { type: "url", placeholder: "https://…" }),
    field("title", t("jobs.add.title"), { required: true }),
    field("company", t("jobs.add.company")),
    field("location", t("jobs.add.place")),
    field("deadline", t("jobs.add.deadline"), { type: "date" }),
    field("posted", t("jobs.add.posted"), { type: "date" }),
    h("label", { class: "field" }, t("jobs.add.type"),
      f.category = h("select", { name: "category" }, h("option", { value: "" }, t("jobs.add.typeAuto")),
        state.job_types.map(x => h("option", { value: x }, categoryName(x))))),
    h("label", { class: "field", style: "grid-column: 1 / -1" }, t("jobs.add.description"),
      f.ad_text = h("textarea", { name: "ad_text" })),
    h("label", { class: "check", style: "grid-column: 1 / -1" }, share, " ", t("jobs.add.share")),
    h("div", { class: "row", style: "grid-column: 1 / -1" }, h("button", { type: "submit" }, t("jobs.add.save")),
      h("button", { type: "button", class: "secondary", onclick: () => { details.hidden = true; out.replaceChildren(); } }, t("common.cancel"))));

  function fill(values) {
    for (const [k, el] of Object.entries(f)) if (values[k] != null) el.value = values[k];
    details.hidden = false;
    f.title.focus();
  }

  async function read(e) {
    e?.preventDefault();
    readBtn.disabled = true; readBtn.textContent = t("jobs.add.reading");
    out.replaceChildren();
    try {
      const r = await api("/api/jobs/preview", { method: "POST", body: { url: link.value.trim() } });
      if (r.duplicate) {
        details.hidden = true;
        out.replaceChildren(message(`${errorText({ message: r.reason, code: r.code, vars: r.vars })} (“${r.duplicate.title}”${r.duplicate.status ? `, ${t(`status.${r.duplicate.status}`)}` : ""})`));
      } else if (r.readable) {
        details.reset();
        fill({ ...r, ad_text: r.ad_text || prefill?.text || "" });
        out.replaceChildren(message(r.method === "jsonld" ? t("jobs.add.readStructured") : t("jobs.add.readText")));
      } else {
        details.reset();
        fill({ url: link.value.trim(), title: prefill?.title || "", ad_text: prefill?.text || "" });
        out.replaceChildren(message(errorText({ message: r.reason, code: r.code, vars: r.vars }), true));
      }
    } catch (err) {     // e.g. not a public address: still let the member type the details in
      details.reset();
      fill({ url: link.value.trim(), title: prefill?.title || "", ad_text: prefill?.text || "" });
      out.replaceChildren(message(err.message, true));
    }
    readBtn.disabled = false; readBtn.textContent = t("jobs.add.read");
  }

  async function save(e) {
    e.preventDefault();
    const body = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value]));
    body.share = share.checked;
    try {
      const r = await api("/api/jobs", { method: "POST", body });
      details.reset(); details.hidden = true; link.value = "";
      out.replaceChildren(message(r.existing ? t("jobs.add.existing") : share.checked ? t("jobs.add.shared") : t("jobs.add.saved")));
      onAdded();
    } catch (err) { out.replaceChildren(message(err.message, true)); }
  }

  // The bookmarklet opens Jobpult on this page with the ad's address, title and any selected text
  const code = `javascript:(()=>{const t=String(getSelection()).slice(0,6000);` +
    `window.open(${JSON.stringify(location.origin + location.pathname)}+'#/myjobs?add='+encodeURIComponent(location.href)` +
    `+'&title='+encodeURIComponent(document.title.slice(0,200))+'&text='+encodeURIComponent(t))})()`;
  const card = h("section", { class: "card add-job" },
    h("h2", null, t("jobs.add.heading")),
    h("form", { class: "add-job-bar", onsubmit: read }, link, readBtn),
    h("p", { class: "muted small" }, t("jobs.add.privacy"), " ",
      h("button", { type: "button", class: "link", onclick: () => { details.reset(); fill({ url: link.value.trim() }); out.replaceChildren(); } },
        t("jobs.add.byHand"))),
    h("details", { class: "menu small" }, h("summary", null, t("jobs.bookmarklet")),
      h("p", { class: "small" }, t("jobs.bookmarklet.drag"), " ",
        h("a", { class: "btn secondary", href: code, onclick: e => e.preventDefault() }, t("jobs.bookmarklet.button"))),
      h("p", { class: "muted small" }, t("jobs.bookmarklet.help"))),
    out, details);

  if (prefill?.url) { link.value = prefill.url; read(); }
  return card;
}

// One page body for both views. mode "discover": the shared listings in the member's fields (Discover → Jobs).
// mode "mine": the jobs the member saved or added, with status, the fit check and the add form (My jobs → Saved jobs).
async function renderJobs(main, query, mode) {
  const state = await getState();
  const categoryName = categoryNamer(state);
  const statusName = s => t(`status.${s}`);
  const params = new URLSearchParams(query || "");
  if (mode === "discover" && params.get("add")) {      // old bookmarklets and links: adding is part of My jobs
    location.replace(`#/myjobs?${query}`);
    return;
  }
  const prefill = params.get("add") ? { url: params.get("add"), title: params.get("title") || "", text: params.get("text") || "" } : null;
  if (prefill) history.replaceState(null, "", "#/myjobs");
  const tab = mode;
  const status = h("span", { class: "muted small", role: "status" });
  const checkBtn = state.user.is_admin && mode === "discover" ? h("button", { class: "secondary", onclick: startCheck }, t("admin.check")) : null;
  const classifyStatus = h("span", { class: "muted small", role: "status" });
  const classifyBtn = state.user.is_admin && mode === "discover" && state.llm.mode === "live"
    ? h("button", { class: "secondary", onclick: startClassify }, t("admin.classify")) : null;
  const fieldNames = state.fields.filter(f => state.user_fields.includes(f.id)).map(f => (lang() === "fi" ? f.label_fi : f.label_en));
  const listArea = h("div");
  const summary = h("div", { class: "job-summary", "aria-live": "polite" });
  const title = mode === "mine" ? h("h1", null, t("myjobs.title.1"), h("span", { class: "serif" }, t("myjobs.title.2")))
    : h("h1", null, t("jobs.title.1"), h("span", { class: "serif" }, t("jobs.title.2")));
  main.append(await gettingStarted(),
    h("div", { class: "page-head" },
      h("div", null, title,
        h("p", { class: "muted" }, mode === "mine" ? t("myjobs.lede")
          : t("jobs.lede", { fields: fieldNames.join(", ") || t("jobs.yourFields") }))),
      h("div", { class: "page-head-side" }, status)),
    mode === "mine" ? addCard(state, load, prefill, categoryName) : "",
    checkBtn || classifyBtn ? h("div", { class: "row" }, checkBtn || "", classifyBtn || "", classifyStatus) : "",
    summary, listArea);

  async function startCheck() {
    await api("/api/scrape", { method: "POST" });
    poll();
  }
  async function startClassify() {
    try { await api("/api/jobs/classify", { method: "POST", body: {} }); pollClassify(); }
    catch (err) { classifyStatus.textContent = err.message; }
  }
  async function pollClassify() {
    const c = await api("/api/jobs/classify");
    classifyBtn.disabled = c.running;
    classifyStatus.textContent = c.running
      ? t("admin.classify.running", { message: c.message, done: c.done, total: c.total })
      : c.result ? t("admin.classify.done", { checked: c.result.classified, failed: c.result.failed || 0, waiting: c.waiting })
      : t("admin.classify.waiting", { count: c.waiting });
    if (c.running) setTimeout(pollClassify, 3000);
    else if (c.result) load();
  }
  async function poll() {
    const s = await api("/api/scrape");
    checkBtn.disabled = s.running;
    status.textContent = s.running
      ? t("admin.check.running", { message: s.message, done: s.done, total: s.total })
      : (s.result ? t("admin.check.finished", { found: s.result.found, new: s.result.new }) : "");
    if (s.running) setTimeout(poll, 3000);
    else if (s.result) {
      load();
      checkBtn.focus();
    }
  }

  const filters = { status: store("jobs.status") || "" };
  let view = loadView();          // sort + filters, saved as one preference
  let typeOrder = loadTypeOrder(state.job_types);
  let typeOrderOpen = false;
  let jobs = [];
  const saveView = () => store("jobs.view", JSON.stringify(view));

  async function load(restoreKey) {
    const data = await api("/api/jobs?scope=mine");
    jobs = data.jobs;
    const c = data.latest_check;
    const newCount = jobs.filter(j => j.is_new).length;
    if (mode === "discover" && !checkBtn?.disabled) status.textContent = c
      ? t("jobs.updated", { when: dateTime(c.finished_at), count: newCount }) + (c.error ? ` (${t("jobs.updated.error", { error: c.error })})` : "")
      : t("jobs.notChecked");
    draw(restoreKey);
  }

  // skip: leave one filter out (the Type chips count jobs that pass every other filter)
  const isMine = j => Boolean(j.private || j.status);
  const openFit = new Set(), fitNotes = {};      // jobs whose fit panel is open; messages for them
  function passes(j, skip) {
    const d = j.days_left;
    return ((tab === "mine") === isMine(j)) && (tab !== "mine" || !filters.status || (filters.status === "none" ? !j.status : j.status === filters.status)) &&
      (!view.posted || (j.posted && j.posted >= daysAgo(+view.posted))) &&
      (view.deadline !== "none" || !j.deadline) &&
      (!(+view.deadline) || (d != null && d >= 0 && d <= +view.deadline)) &&
      (!view.hideExpired || d == null || d >= 0) &&
      (skip === "type" || !view.types.length || view.types.includes(j.category)) &&
      (!view.minMatch || j.match.score >= view.minMatch) &&
      (view.finnish !== "hide-required" || j.finnish?.level !== "required") &&
      (view.finnish !== "open" || ["not_needed", "preferred"].includes(j.finnish?.level));
  }

  function clickSort(key, shift) {
    const i = view.sort.findIndex(s => s.key === key);
    if (i >= 0) {
      if (view.sort[i].dir === 1) view.sort[i].dir = -1;
      else view.sort.splice(i, 1);
    } else if (shift) {
      if (view.sort.length >= MAX_LEVELS) view.sort.pop();
      view.sort.push({ key, dir: 1 });
    } else view.sort = [{ key, dir: 1 }];
    saveView(); update();
  }

  function moveSort(from, to) {
    if (to < 0 || to >= view.sort.length || from === to) return;
    const [s] = view.sort.splice(from, 1);
    view.sort.splice(to, 0, s);
    saveView(); update();
  }

  function moveType(i, step) {
    [typeOrder[i], typeOrder[i + step]] = [typeOrder[i + step], typeOrder[i]];
    store("jobs.typeOrder", JSON.stringify(typeOrder));
    update();
  }

  // The filter controls are built once (and on Reset) so a dragged slider keeps focus;
  // update() redraws the sort chips, Type chips and the list around them.
  const translation = translateSwitch(() => tableArea);
  const controls = h("div", { class: "job-filters" }), typeChips = h("div", { class: "row chip-row" }), sortChips = h("div", { class: "row chip-row" }), tableArea = h("div");
  listArea.replaceChildren(controls, typeChips, sortChips, tableArea);

  function draw(restoreKey) {
    const sel = (value, onchange, options, label) => h("select", { "aria-label": label, onchange: e => { onchange(e.target.value); update(); } },
      options.map(([v, text]) => h("option", { value: v, selected: value === v }, text)));
    const setView = key => v => { view[key] = v; saveView(); };
    const matchOut = h("output", null, view.minMatch);
    controls.replaceChildren(translation.element,
      h("div", { class: "row" },
      h("label", { class: "field" }, t("jobs.filter.posted"), sel(view.posted, setView("posted"),
        [["", t("jobs.filter.anyTime")], ...["3", "7", "14", "30"].map(n => [n, t("jobs.filter.lastDays", { count: +n })])])),
      h("label", { class: "field" }, t("jobs.filter.deadline"), sel(view.deadline, setView("deadline"),
        [["", t("jobs.filter.any")], ...["3", "7", "14"].map(n => [n, t("jobs.filter.closingIn", { count: +n })]), ["none", t("jobs.filter.noDeadline")]])),
      h("label", { class: "field" }, t("jobs.filter.finnish"), sel(view.finnish, setView("finnish"),
        [["", t("jobs.filter.any")], ["hide-required", t("jobs.filter.hideRequired")], ["open", t("jobs.filter.open")]])),
      tab === "mine" ? h("label", { class: "field" }, t("jobs.filter.status"), sel(filters.status, v => { filters.status = v; store("jobs.status", v); },
        [["", t("jobs.filter.all")], ["none", t("jobs.noStatusYet")], ...state.statuses.map(s => [s, statusName(s)])])) : "",
      h("label", { class: "field match-filter" }, h("span", null, t("jobs.filter.matchAtLeast"), " ", matchOut),
        h("input", { type: "range", min: 0, max: 100, step: 5, value: view.minMatch, "aria-label": t("jobs.filter.matchAtLeast"),
        oninput: e => { view.minMatch = +e.target.value; matchOut.textContent = view.minMatch; saveView(); update(); } })),
      h("label", { class: "check" }, h("input", { type: "checkbox", checked: view.hideExpired,
        onchange: e => { view.hideExpired = e.target.checked; saveView(); update(); } }), t("jobs.filter.hideExpired")),
      h("button", { class: "secondary small", "data-focus": "reset", onclick: () => {
        view = defaultView(); filters.status = "";
        saveView(); store("jobs.status", ""); draw("reset");
      } }, t("jobs.filter.reset"))));
    update(restoreKey);
  }

  function statusSummary(mine) {
    if (tab !== "mine" || !mine.length) return [];
    const unsaved = mine.filter(j => !j.status).length;
    return [...state.statuses.map(st => [st, mine.filter(j => j.status === st).length]).filter(([, n]) => n)
      .map(([st, n]) => h("span", { class: "tag status", "data-status": st }, `${statusName(st)} ${n}`)),
      unsaved ? h("span", { class: "tag" }, `${t("jobs.noStatusYet")} ${unsaved}`) : ""];
  }

  function update(restoreKey) {
    // Re-rendering replaces the buttons, so put keyboard focus back on the same one
    const focusKey = restoreKey || (document.activeElement && document.activeElement.dataset.focus);

    const mine = jobs.filter(isMine);
    summary.replaceChildren(...statusSummary(mine));

    const counts = {};
    for (const j of jobs) if (j.category && passes(j, "type")) counts[j.category] = (counts[j.category] || 0) + 1;
    const present = [...new Set(jobs.filter(j => (tab === "mine") === isMine(j)).map(j => j.category).filter(Boolean))];
    const types = [...typeOrder.filter(x => present.includes(x)), ...present.filter(x => !typeOrder.includes(x)).sort()];
    typeChips.replaceChildren(h("span", { class: "chip-label" }, t("jobs.type")),
      ...types.map(x => h("button", { class: "chip toggle", "aria-pressed": view.types.includes(x) ? "true" : "false", "data-focus": "type:" + x,
        onclick: () => {
          view.types = view.types.includes(x) ? view.types.filter(y => y !== x) : [...view.types, x];
          saveView(); update();
        } }, `${categoryName(x)} (${counts[x] || 0})`)),
      h("details", { class: "menu", open: typeOrderOpen, ontoggle: e => { typeOrderOpen = e.target.open; } },
        h("summary", { class: "small" }, t("jobs.typeOrder")),
        h("ol", { class: "small" }, typeOrder.map((x, i) => h("li", null, categoryName(x), " ",
          h("button", { class: "link", disabled: i === 0, "aria-label": t("jobs.typeOrder.up", { name: categoryName(x) }), "data-focus": "up:" + x, onclick: () => moveType(i, -1) }, "↑"), " ",
          h("button", { class: "link", disabled: i === typeOrder.length - 1, "aria-label": t("jobs.typeOrder.down", { name: categoryName(x) }), "data-focus": "down:" + x,
            onclick: () => moveType(i, 1) }, "↓"))))));

    const arrow = s => s.dir === 1 ? "↑" : "↓";
    sortChips.replaceChildren(h("span", { class: "chip-label" }, t("jobs.sortBy")),
      ...SORTABLE.map(key => {
        const i = view.sort.findIndex(s => s.key === key), s = view.sort[i];
        return h("button", { class: "chip toggle", "aria-pressed": s ? "true" : "false", "data-focus": "sortkey:" + key,
          title: t("jobs.sort.help"),
          onclick: e => clickSort(key, e.shiftKey) }, sortName(key), s ? ` ${arrow(s)}${view.sort.length > 1 ? ` ${i + 1}` : ""}` : "");
      }),
      view.sort.length > 1 ? h("span", { class: "chip-label" }, t("jobs.priority")) : "",
      ...(view.sort.length > 1 ? view.sort.map((s, i) => h("span", { class: "chip", draggable: "true", tabindex: 0, "data-focus": "sort:" + s.key,
        title: t("jobs.priority.help"),
        ondragstart: e => { e.dataTransfer.setData("text/plain", String(i)); e.dataTransfer.effectAllowed = "move"; },
        ondragover: e => e.preventDefault(),
        ondrop: e => { e.preventDefault(); moveSort(+e.dataTransfer.getData("text/plain"), i); },
        onkeydown: e => {
          if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); moveSort(i, i + (e.key === "ArrowLeft" ? -1 : 1)); }
        } },
        h("b", null, i + 1), ` ${sortName(s.key)} ${arrow(s)}`,
        h("button", { class: "chip-x", "aria-label": t("jobs.sort.remove", { name: sortName(s.key) }),
          onclick: () => { view.sort.splice(i, 1); saveView(); update(); } }, "×"))) : []));

    const shown = sortJobs(jobs.filter(j => passes(j)), view.sort, typeOrder);

    const fitActions = j => {
      const toggle = label => h("button", { class: "link small", "aria-expanded": openFit.has(j.id) ? "true" : "false",
        "data-focus": `fit:${j.id}`, onclick: () => { openFit.has(j.id) ? openFit.delete(j.id) : openFit.add(j.id); update(`fit:${j.id}`); } }, label);
      if (j.fit) return [fitBadge(j.fit), toggle(openFit.has(j.id) ? t("jobs.fit.hide") : t("jobs.fit.why"))];
      if (!j.status || j.status === "Saved") return [h("button", { class: "accent small", "data-focus": `fit:${j.id}`,
        title: t("jobs.shortlist.help"),
        onclick: async e => {
          e.target.disabled = true; e.target.textContent = t("jobs.checking");
          try { const r = await evaluate(j.id, true); fitNotes[j.id] = r.message ? errorText(r) : ""; }
          catch (err) { fitNotes[j.id] = err.message; }
          openFit.add(j.id); load(`fit:${j.id}`);
        } }, t("jobs.shortlist"))];
      return [toggle(openFit.has(j.id) ? t("jobs.fit.hideFit") : t("jobs.fit.check"))];
    };

    const jobCard = j => {
      const fin = finnishInfo(j);
      const words = [];
      for (const w of j.match.words || []) if (words.length < 3 && !words.some(x => x.slice(0, 5) === w.slice(0, 5))) words.push(w);
      const soon = j.days_left != null && j.days_left >= 0 && j.days_left <= 3 && (!j.status || ["Saved", "Shortlisted"].includes(j.status));
      const meta = [j.company, j.location ? places(j.location) : "", j.posted ? t("jobs.posted", { date: day(j.posted) }) : "",
        j.deadline ? h("span", { class: soon ? "overdue" : "" }, `${day(j.deadline)} · ${daysText(j.days_left, j.deadline)}`) : ""].filter(Boolean);
      const actions = tab === "discover"
        ? [h("button", { class: "secondary", "data-focus": `save:${j.id}`, "aria-label": t("jobs.saveLabel", { title: j.title }),
            onclick: async () => { await api(`/api/jobs/${j.id}/status`, { method: "POST", body: { status: "Saved" } }); load(`save:${j.id}`); } }, t("common.save"))]
        : [h("select", { class: "status", "data-status": j.status || "", "data-focus": `status:${j.id}`, "aria-label": t("jobs.statusFor", { title: j.title }), onchange: async e => {
            await api(`/api/jobs/${j.id}/status`, { method: "POST", body: { status: e.target.value } });
            load(`status:${j.id}`);
          } }, h("option", { value: "" }, t("jobs.noStatus")), state.statuses.map(s => h("option", { value: s, selected: j.status === s }, statusName(s)))),
          ...fitActions(j),
          j.status && j.status !== "Rejected" ? h("a", { class: "btn small", href: `#/prepare?job=${j.id}` }, t("common.prepare")) : ""];
      return h("article", { class: "job-card" + (j.status === "Rejected" ? " is-rejected" : "") },
        fitRing(j),
        h("div", { class: "job-main" },
          h("h3", null, j.url ? h("a", { href: j.url, target: "_blank", rel: "noopener", ...sourceAttrs(j) }, j.title)
            : h("span", sourceAttrs(j), j.title)),
          h("p", { class: "job-meta muted" }, ...meta.flatMap((m, i) => i ? [" · ", m] : [m])),
          h("p", { class: "job-tags" },
            j.is_new ? h("span", { class: "tag new" }, t("jobs.new")) : "",
            j.private ? h("span", { class: "tag" }, t("jobs.onlyYou")) : "",
            j.category ? h("span", { class: "tag" }, categoryName(j.category)) : "",
            words.length ? h("span", { class: "tag strength", title: j.match.slug ? t("jobs.matchedWith", { cv: j.match.slug }) : "" }, `✓ ${words.join(", ")}`) : "",
            fin.tag),
          fin.more,
          h("p", { class: "job-source muted small" },
            j.source === "Community" ? t("discover.source.member") : j.manual ? t("jobs.byHand") : j.source || "",
            j.use_cv && j.cv_ready ? ` · ${t("jobs.matchedCv", { cv: j.use_cv, language: j.use_cv_language.toUpperCase() })}` : "",
            !j.has_ad_text && j.url ? [" · ", h("button", { class: "link small", "data-focus": `fetch:${j.id}`, onclick: async e => {
              e.target.disabled = true; e.target.textContent = t("jobs.fetch.reading");
              try { await api(`/api/jobs/${j.id}/fetch`, { method: "POST" }); load(`fetch:${j.id}`); }
              catch (err) {
                e.target.disabled = false;
                e.target.textContent = t("jobs.fetch.retry", { error: err.message });
                e.target.focus();
              }
            } }, t("jobs.fetch"))] : "")),
        h("div", { class: "job-actions" }, ...actions.filter(Boolean)),
        tab === "mine" && openFit.has(j.id) ? h("div", { class: "job-fit" }, fitPanel(j.id, () => load(`fit:${j.id}`), fitNotes[j.id])) : "");
    };

    const listed = jobs.filter(j => (tab === "mine") === isMine(j)).length;
    tableArea.replaceChildren(
      h("p", { class: "muted small job-count" }, t("jobs.count", { shown: shown.length, count: listed }), " ", t("jobs.ringHelp")),
      shown.length ? h("div", { class: "job-list" }, shown.map(jobCard))
        : h("div", { class: "empty-state" },
            h("p", { class: "empty-title" }, tab === "mine" && !jobs.some(isMine) ? t("myjobs.empty") : t("jobs.empty.filters")),
            h("p", null, tab === "mine" && !jobs.some(isMine) ? t("myjobs.empty.text")
              : jobs.length ? t("jobs.empty.loosen") : t("jobs.empty.none"))));

    const focusTargets = [...listArea.querySelectorAll("[data-focus]")];
    const again = focusKey && focusTargets.find(el => el.dataset.focus === focusKey);
    const fetchFallback = focusKey?.startsWith("fetch:")
      ? focusTargets.find(el => el.dataset.focus === `status:${focusKey.slice("fetch:".length)}`)
      : null;
    (again || fetchFallback)?.focus();
    translation.apply();      // swaps in English titles when the switch is on English
  }

  await load();
  if (checkBtn) poll();
  if (classifyBtn) pollClassify();
}

// Discover (id "jobs") is pages/discover.js, which searches on the server; this page lists the member's own jobs
register({ id: "myjobs", render: (main, query) => renderJobs(main, query, "mine") });
