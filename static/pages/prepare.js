// Prepare: for one of my jobs, a tailored CV, a cover letter and a short application email, as a workspace:
// the documents on the left, the letter being edited in the middle, a live preview of the page on the right.
// The master profile (main CV + practical details) is set once and used for every job.
// The documents' own language is chosen per document (English, Finnish or both); it is not the interface language.
import { api, h, register, message, getState } from "../core.js";
import { has, t } from "../i18n.js";

const langName = code => (has(`lang.${code}`) ? t(`lang.${code}`) : code);
const WRITERS = ["llm", "mock", "copy"];
const writer = method => t(`prepare.writer.${WRITERS.includes(method) ? method : "copy"}`);
const profileLabel = (key, fallback) => (has(`prepare.profile.${key}`) ? t(`prepare.profile.${key}`) : fallback);

function profileCard(data, onSaved) {
  const out = h("div", { "aria-live": "polite" });
  const cv = h("select", { name: "master_cv" }, data.cvs.map(c => h("option", { value: c.id, selected: c.id === data.master_cv_id },
    `${c.title} (${langName(c.language)})`)));
  const inputs = Object.fromEntries(Object.keys(data.profile_labels).map(key =>
    [key, h("input", { name: key, value: data.profile[key] || "", maxlength: 200 })]));
  return h("details", { class: "card", open: !data.cvs.length || !Object.values(data.profile).some(Boolean) },
    h("summary", null, t("prepare.profile")),
    data.cvs.length ? h("form", { class: "grid", onsubmit: async e => {
      e.preventDefault();
      const profile = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value]));
      try {
        await api("/api/prepare/profile", { method: "POST", body: { master_cv_id: Number(cv.value), profile } });
        out.replaceChildren(message(t("common.saved")));
        onSaved();
      } catch (err) { out.replaceChildren(message(err.message, true)); }
    } },
      h("label", { class: "field", style: "grid-column: 1 / -1" }, t("prepare.profile.mainCv"), cv),
      h("p", { class: "muted small", style: "grid-column: 1 / -1" }, t("prepare.profile.help")),
      Object.entries(inputs).map(([key, el]) => {
        el.placeholder = has(`prepare.profile.${key}.hint`) ? t(`prepare.profile.${key}.hint`) : "";
        return h("label", { class: "field" }, profileLabel(key, data.profile_labels[key]), el);
      }),
      h("div", { class: "row", style: "grid-column: 1 / -1" }, h("button", { type: "submit" }, t("prepare.profile.save"))), out)
      : h("p", null, t("prepare.profile.noCv"), " ", h("a", { href: "#/cvs" }, t("page.cvs")), "."));
}

// The checks for one document, as a compact summary with the sentence-by-sentence list folded away.
// The reasons for each sentence come from the checker on the server, in English.
function checksView(doc) {
  const c = doc.checks || {};
  const letter = (c.letter_sentences || []).flat(), summary = (c.summary_sentences || []).flat();
  const all = letter.concat(summary);
  const written = all.filter(s => s.status !== "template");
  const supported = written.filter(s => s.status === "supported").length;
  return h("section", { class: "prep-checks", "aria-label": t("prepare.checks") },
    h("p", { class: "overline" }, t("prepare.checks.title")),
    h("div", { class: "prep-check-tags" },
      supported ? h("span", { class: "tag strength" }, t("prepare.checks.supported", { count: supported })) : "",
      c.unsupported ? h("span", { class: "tag gap" }, t("prepare.checks.needSource", { count: c.unsupported })) : "",
      written.length ? h("span", { class: "tag ai" }, t(doc.method === "llm" ? "prepare.checks.byAi" : "prepare.checks.fromCv", { count: written.length })) : "",
      (c.style || []).length ? h("span", { class: "tag warn" }, t("prepare.checks.style", { words: c.style.join(", ") })) : ""),
    (c.ad_blockers || []).length ? h("p", { class: "small" }, t("prepare.checks.blockers", { items: c.ad_blockers.join(", ") })) : "",
    c.notice ? h("p", { class: "muted small" }, c.notice) : "",
    h("details", { class: "small" }, h("summary", null, t("prepare.checks.how")),
      h("ol", { class: "draft-sentences" }, all.map(s => h("li", { class: s.status },
        s.status === "unsupported" ? h("strong", null, t("prepare.checks.unsupported"), " ") : "", s.text,
        s.status === "template" ? h("div", { class: "muted" }, t("prepare.checks.template")) : "",
        (s.reasons || []).length ? h("ul", null, s.reasons.map(r => h("li", null, r))) : "",
        (s.fact_ids || []).length ? h("div", { class: "muted" }, t("prepare.checks.basedOn", { facts: s.fact_ids.join(", ") })) : "")))));
}

// A textarea that grows with its text, so the letter reads like a page instead of a stack of boxes
function grow(el) {
  const fit = () => { el.style.height = "auto"; el.style.height = `${el.scrollHeight + 2}px`; };
  el.addEventListener("input", fit);
  requestAnimationFrame(fit);
  return el;
}

function documentView(doc) {
  const L = doc.letter, out = h("div", { "aria-live": "polite" });
  const heading = h("span", { class: "tag warn" }, t("prepare.edited"));
  heading.hidden = !doc.edited;
  const input = (label, value, attrs = {}) => {
    const el = h(attrs.rows ? "textarea" : "input", { ...attrs, "aria-label": label });
    el.value = value || "";
    return attrs.rows ? grow(el) : el;
  };
  // The letter is in its own language (doc.language): only the labels around it follow the interface
  const date = input(t("prepare.letter.date"), L.date, { class: "letter-date", lang: doc.language });
  const recipient = input(t("prepare.letter.recipient"), L.recipient, { rows: 2, class: "letter-recipient", lang: doc.language });
  const subject = input(t("prepare.letter.subject"), L.subject, { class: "letter-subject", lang: doc.language });
  const greeting = input(t("prepare.letter.greeting"), L.greeting, { class: "letter-greeting", lang: doc.language });
  const closing = input(t("prepare.letter.closing"), L.closing, { class: "letter-closing", lang: doc.language });
  const sentenceGroups = (doc.checks?.letter_sentences || []);
  const paragraphs = L.paragraphs.map((p, i) => {
    const sentences = sentenceGroups[i] || [];
    const unsupported = sentences.filter(s => s.status === "unsupported");
    const written = sentences.some(s => s.status !== "template");
    const el = input(t("prepare.letter.paragraph", { n: i + 1 }), p, { rows: 2, class: "letter-paragraph", lang: doc.language });
    const box = h("div", { class: "letter-block" + (unsupported.length ? " is-unsupported" : written ? " is-ai" : "") },
      written ? h("span", { class: "tag ai" }, writer(doc.method), ` · ${t("prepare.editFreely")}`) : "",
      el,
      unsupported.length ? h("p", { class: "letter-note small" },
        unsupported.length === 1 ? t("prepare.notInCv.one", { sentence: unsupported[0].text }) : t("prepare.notInCv.many", { count: unsupported.length }),
        " ", t("prepare.notInCv.fix")) : "");
    return [box, el];
  });
  const to = input(t("prepare.email.to"), doc.email.to, { type: "text", placeholder: t("prepare.email.toHint") });
  const esubject = input(t("prepare.email.subject"), doc.email.subject, { lang: doc.language });
  const ebody = input(t("prepare.email.body"), doc.email.body, { rows: 10, lang: doc.language });

  // Live preview of the letter page, redrawn as the member types
  const preview = h("div", { class: "letter-page", "aria-hidden": "true", lang: doc.language });
  function drawPreview() {
    preview.replaceChildren(
      h("div", { class: "lp-head" }, h("div", null, h("strong", null, L.name || ""), h("span", null, L.job_title || "")),
        h("div", { class: "lp-contact" }, [L.location, L.phone, L.email].filter(Boolean).map(x => h("span", null, x)))),
      h("p", null, date.value),
      h("p", { class: "lp-pre" }, recipient.value),
      h("p", null, h("strong", null, subject.value)),
      h("p", null, greeting.value),
      ...paragraphs.map(([, el]) => h("p", null, el.value)),
      h("p", { class: "lp-pre" }, closing.value),
      h("p", { class: "lp-pre" }, [L.name, L.phone, L.email].filter(Boolean).join("\n")));
  }
  for (const el of [date, recipient, subject, greeting, closing, ...paragraphs.map(([, el]) => el)]) el.addEventListener("input", drawPreview);
  drawPreview();

  async function save() {
    try {
      await api(`/api/documents/${doc.id}`, { method: "POST", body: {
        letter: { date: date.value, subject: subject.value, recipient: recipient.value, greeting: greeting.value,
                  closing: closing.value, paragraphs: paragraphs.map(([, el]) => el.value) },
        email: { to: to.value, subject: esubject.value, body: ebody.value } } });
      out.replaceChildren(message(t("prepare.saved")));
      heading.hidden = false;
      return true;
    } catch (err) { out.replaceChildren(message(err.message, true)); return false; }
  }
  const copy = h("button", { type: "button", class: "secondary", onclick: async () => {
    try { await navigator.clipboard.writeText(ebody.value); copy.textContent = t("common.copied"); }
    catch (e) { copy.textContent = t("common.copyManually"); }
  } }, t("prepare.email.copy"));
  const mailto = () => `mailto:${encodeURIComponent(to.value.trim()).replace(/%2C/g, ",").replace(/%40/g, "@")}` +
    `?subject=${encodeURIComponent(esubject.value)}&body=${encodeURIComponent(ebody.value)}`;
  const pdfLink = h("a", { class: "btn secondary", href: `/api/documents/${doc.id}/letter.pdf`, target: "_blank", rel: "noopener",
    onclick: async e => { e.preventDefault(); if (await save()) window.open(`/api/documents/${doc.id}/letter.pdf`, "_blank", "noopener"); } },
    t("prepare.letter.pdf"));

  // Three documents, one shown at a time
  const panes = {
    letter: h("div", { class: "prep-pane letter-editor" },
      h("div", { class: "letter-meta" }, date, recipient), subject, greeting, paragraphs.map(([box]) => box), closing,
      h("p", { class: "muted small" }, t("prepare.letter.header")),
      h("div", { class: "row" }, h("button", { type: "button", onclick: save }, t("prepare.saveBoth")), pdfLink,
        h("a", { class: "btn secondary", href: `/api/documents/${doc.id}/letter.txt` }, t("prepare.letter.text")))),
    cv: h("div", { class: "prep-pane" },
      h("h3", null, t("prepare.tab.cv")),
      doc.tailored_cv ? [h("p", null, t("prepare.cv.about", { title: doc.tailored_cv.title })),
        h("div", { class: "row" }, h("a", { class: "btn", href: `/api/cvs/${doc.tailored_cv.id}/formatted.pdf`, target: "_blank", rel: "noopener" }, t("prepare.cv.pdf")),
          h("a", { class: "btn secondary", href: "#/cvs" }, t("prepare.cv.edit")))]
        : h("p", { class: "muted" }, t("prepare.cv.none"))),
    email: h("div", { class: "prep-pane" },
      h("h3", null, t("prepare.tab.email")),
      h("p", { class: "muted small" }, t("prepare.email.about")),
      h("label", { class: "field" }, t("prepare.email.to"), to), h("label", { class: "field" }, t("prepare.email.subject"), esubject),
      h("label", { class: "field" }, t("prepare.email.body"), ebody),
      h("div", { class: "row" }, h("button", { type: "button", onclick: save }, t("prepare.saveBoth")), copy,
        h("a", { class: "btn secondary", href: "#", onclick: e => { e.preventDefault(); location.href = mailto(); } }, t("prepare.email.open")))),
  };
  const tabs = h("div", { class: "prep-tabs", role: "tablist", "aria-label": t("prepare.documents") });
  const notes = { letter: t("prepare.tab.letter.note", { count: L.paragraphs.length }),
    cv: doc.tailored_cv ? t("prepare.tab.cv.note") : t("prepare.tab.cv.noteNone"), email: t("prepare.tab.email.note") };
  function show(id) {
    for (const [key, pane] of Object.entries(panes)) pane.hidden = key !== id;
    for (const b of tabs.children) b.setAttribute("aria-selected", b.dataset.pane === id ? "true" : "false");
  }
  tabs.append(...["letter", "cv", "email"].map(id =>
    h("button", { type: "button", role: "tab", class: "prep-tab", "data-pane": id, onclick: () => show(id) },
      h("strong", null, t(`prepare.tab.${id}`)), h("span", null, notes[id]))));
  show("letter");

  return h("section", { class: "prep-workspace", "aria-label": t("prepare.documentsIn", { language: langName(doc.language) }) },
    h("aside", { class: "prep-side" }, tabs, checksView(doc), h("p", { class: "small" }, heading)),
    h("div", { class: "prep-editor" }, ...Object.values(panes), out),
    h("aside", { class: "prep-preview" }, h("p", { class: "overline" }, t("prepare.preview")), preview,
      h("p", { class: "muted small" }, t("prepare.savesAs", { file: doc.letter_file }))));
}

register({
  id: "prepare",
  async render(main, query) {
    const state = await getState();
    const data = await api("/api/prepare");
    const params = new URLSearchParams(query || "");
    let jobId = Number(params.get("job")) || data.jobs[0]?.id;
    const titleJob = h("span", { class: "serif" });
    const head = h("div", { class: "page-head" },
      h("div", null, h("p", { class: "overline" }, t("prepare.overline")), h("h1", null, t("prepare.title"), " ", titleJob),
        h("p", { class: "muted" }, t("prepare.lede"))));
    const area = h("div");
    main.append(head, area, profileCard(data, () => getState(true)));
    if (!data.jobs.length) {
      titleJob.textContent = t("prepare.pickJob");
      area.append(h("div", { class: "empty-state" }, h("p", { class: "empty-title" }, t("prepare.empty")),
        h("p", null, t("prepare.empty.save"), " ", h("a", { href: "#/jobs" }, t("page.jobs")), " ", t("prepare.empty.or"), " ",
          h("a", { href: "#/myjobs" }, t("nav.myjobs")), ".")));
      return;
    }
    if (!data.jobs.some(j => j.id === jobId)) jobId = data.jobs[0].id;
    const picker = h("select", { "aria-label": t("prepare.job"), onchange: () => { jobId = Number(picker.value); history.replaceState(null, "", `#/prepare?job=${jobId}`); load(); } },
      data.jobs.map(j => h("option", { value: j.id, selected: j.id === jobId },
        `${j.title}${j.company ? ` – ${j.company}` : ""}${j.status ? ` (${t(`status.${j.status}`)})` : ""}`)));
    head.append(h("div", { class: "page-head-side" }, h("label", { class: "field" }, t("prepare.job"), picker)));
    const jobInfo = h("p", { class: "muted" }), progress = h("div", { "aria-live": "polite" }), docsArea = h("div");
    const langBoxes = Object.fromEntries(["en", "fi"].map(l => [l, h("input", { type: "checkbox", name: `lang-${l}` })]));
    const master = data.cvs.find(c => c.id === data.master_cv_id);
    langBoxes[master?.language || "en"].checked = true;
    const r = { name: h("input", { name: "contact_name", maxlength: 200 }), title: h("input", { name: "contact_title", maxlength: 200 }),
      address: h("textarea", { name: "address", rows: 3 }), email: h("input", { name: "email_to", maxlength: 200, placeholder: "name@company.fi" }) };
    const aiNote = state.llm.mode !== "live" ? t("prepare.ai.mock")
      : state.llm_opt_in ? t("prepare.ai.on") : t("prepare.ai.off");
    const writeBtn = h("button", { type: "submit" }, t("prepare.write"));
    const form = h("form", { class: "grid", onsubmit: e => { e.preventDefault(); write(false); } },
      h("fieldset", { style: "grid-column: 1 / -1" }, h("legend", null, t("prepare.languages")),
        Object.entries(langBoxes).map(([l, el]) => h("label", { class: "check" }, el, ` ${langName(l)}`))),
      h("p", { class: "muted small", style: "grid-column: 1 / -1" }, t("prepare.recipient.help")),
      h("label", { class: "field" }, t("prepare.recipient.name"), r.name), h("label", { class: "field" }, t("prepare.recipient.title"), r.title),
      h("label", { class: "field" }, t("prepare.recipient.email"), r.email),
      h("label", { class: "field", style: "grid-column: 1 / -1" }, t("prepare.recipient.address"), r.address),
      h("p", { class: "muted small", style: "grid-column: 1 / -1" }, aiNote),
      h("div", { class: "row", style: "grid-column: 1 / -1" }, writeBtn));
    const writerBox = h("details", { class: "card prep-write" }, h("summary", null, t("prepare.writeHeading")), form);
    area.append(jobInfo, writerBox, progress, docsArea);

    async function write(replace) {
      const languages = Object.entries(langBoxes).filter(([, el]) => el.checked).map(([l]) => l);
      if (!languages.length) { progress.replaceChildren(message(t("prepare.chooseLanguage"), true)); return; }
      const recipient = Object.fromEntries(Object.entries(r).map(([k, el]) => [k, el.value]));
      try {
        await api(`/api/prepare/${jobId}`, { method: "POST", body: { languages, recipient, replace_edited: replace } });
        load();
      } catch (err) {
        if (err.code === "prepare.edited" && confirm(`${err.message}\n\n${t("prepare.replaceEdited")}`)) return write(true);
        progress.replaceChildren(message(err.message, true));
      }
    }

    let shownLanguage = null;
    async function load() {
      const id = jobId;
      const d = await api(`/api/prepare/${id}`);
      if (id !== jobId) return;
      const j = d.job;
      titleJob.textContent = j.title;
      jobInfo.replaceChildren(...[[j.company, j.location].filter(Boolean).join(", "),
        j.url ? [" · ", h("a", { href: j.url, target: "_blank", rel: "noopener" }, t("prepare.theAd"))] : "",
        j.status ? [" · ", h("span", { class: "tag status", "data-status": j.status }, t(`status.${j.status}`))] : ""].flat());
      if (!j.has_text) jobInfo.append(message(t("prepare.noText"), true));
      writerBox.open = !d.documents.length;
      const task = d.task;
      if (task && (task.status === "queued" || task.status === "running")) {
        writeBtn.disabled = true;
        progress.replaceChildren(h("div", { class: "prep-progress", role: "status" },
          h("strong", null, task.status === "queued" ? t("prepare.queued") : t("prepare.writing")),
          h("span", null, t("prepare.writing.help"))));
        setTimeout(() => { if (main.isConnected) load(); }, 1500);
      } else {
        writeBtn.disabled = false;
        progress.replaceChildren(task && task.status === "failed" ? message(t("prepare.failed", { error: task.error }), true) : "");
      }
      if (!d.documents.length) { docsArea.replaceChildren(); return; }
      const docs = Object.fromEntries(d.documents.map(doc => [doc.language, doc]));
      if (!docs[shownLanguage]) shownLanguage = d.documents[0].language;
      const views = Object.fromEntries(d.documents.map(doc => [doc.language, documentView(doc)]));
      const switcher = d.documents.length > 1 ? h("fieldset", { class: "segmented prep-language" }, h("legend", null, t("prepare.language")),
        d.documents.map(doc => h("label", null,
          h("input", { type: "radio", name: "prep-language", value: doc.language, checked: doc.language === shownLanguage,
            onchange: () => { shownLanguage = doc.language; for (const [l, v] of Object.entries(views)) v.hidden = l !== shownLanguage; } }),
          h("span", null, langName(doc.language))))) : "";
      for (const [l, v] of Object.entries(views)) v.hidden = l !== shownLanguage;
      docsArea.replaceChildren(switcher, ...Object.values(views));
    }
    load();
  },
});
