// Applications → Draft an answer: the question on the left, the answer workspace on the right. The draft uses only
// facts from the CV; every sentence is checked, and sentences the CV can't back up are shown but kept out of the answer.
// The answer's language is chosen here (it follows the CV), not taken from the interface language.
import { api, h, register, message, getState } from "../core.js";
import { t } from "../i18n.js";
import { DRAFT_AD_KEY } from "./shortlist.js";

const words = text => (text.match(/\S+/g) || []).length;

register({
  id: "draft",
  async render(main) {
    const state = await getState();
    const [{ cvs }, { jobs }] = await Promise.all([api("/api/cvs"), api("/api/jobs?scope=mine")]);
    let handed = null;
    try { handed = JSON.parse(sessionStorage.getItem(DRAFT_AD_KEY) || "null"); sessionStorage.removeItem(DRAFT_AD_KEY); }
    catch (e) { handed = null; }

    main.append(h("div", { class: "page-head" }, h("div", null,
      h("h1", null, t("draft.title.1"), h("span", { class: "serif" }, t("draft.title.2"))),
      h("p", { class: "muted" }, t("draft.lede")))));
    if (!cvs.length) {
      main.append(h("div", { class: "empty-state" }, h("p", { class: "empty-title" }, t("draft.noCv")),
        h("p", null, t("draft.noCv.text"), " ", h("a", { href: "#/cvs" }, t("cv.empty.fill")), ".")));
      return;
    }
    const modeNote = state.llm.mode === "live" && !state.llm_opt_in
      ? h("p", { class: "msg", role: "note" }, t("draft.aiOff"), " ", h("a", { href: "#/account" }, t("draft.aiOff.link")), " ", t("draft.aiOff.after"))
      : state.llm.mode !== "live" ? h("p", { class: "muted small" }, t("draft.mock")) : "";

    const f = {};
    const adSource = h("select", { onchange: () => { jobField.hidden = adSource.value !== "job"; pasteField.hidden = adSource.value !== "paste"; } },
      h("option", { value: "job" }, t("draft.about.job")), h("option", { value: "paste" }, t("draft.about.paste")));
    // Your active jobs first (not rejected or "not a fit"), then the ones you collected without a status
    const rank = j => j.status && !["Rejected", "Not a fit"].includes(j.status) ? 0 : j.status ? 2 : 1;
    const choices = jobs.filter(j => rank(j) < 2).sort((a, b) => rank(a) - rank(b));
    const jobField = h("label", { class: "field" }, t("prepare.job"), f.job = h("select", null, choices.map(j => h("option", { value: j.id }, `${j.title}${j.company ? ` – ${j.company}` : ""}`))));
    const pasteField = h("label", { class: "field", hidden: true }, t("draft.theAd"), f.ad = h("textarea", { rows: 6 }));
    if (handed || !choices.length) {
      adSource.value = "paste"; jobField.hidden = true; pasteField.hidden = false;
      f.ad.value = handed ? handed.text : "";
    }
    f.cv = h("select", { onchange: () => { f.language.value = cvs.find(c => String(c.id) === f.cv.value)?.language || "en"; } },
      cvs.map(cv => h("option", { value: cv.id }, cv.title)));
    f.language = h("select", null, h("option", { value: "en" }, t("lang.en")), h("option", { value: "fi" }, t("lang.fi")));
    f.language.value = cvs[0].language || "en";
    f.question = h("textarea", { required: true, maxlength: 1000, rows: 3, placeholder: t("draft.question.placeholder") });
    f.limit = h("input", { type: "number", min: 10, max: 1000, value: 150, required: true });
    const draftBtn = h("button", { type: "submit" }, t("draft.submit"));

    const out = h("section", { class: "answer-workspace", "aria-live": "polite", "aria-label": t("draft.yourAnswer") },
      h("div", { class: "empty-state" }, h("p", { class: "empty-title" }, t("draft.empty")),
        h("p", null, t("draft.empty.text"))));

    main.append(h("div", { class: "draft-layout" },
      h("form", { class: "card draft-form", onsubmit: submit },
        h("label", { class: "field" }, t("draft.question"), f.question),
        h("div", { class: "cv-grid" }, h("label", { class: "field" }, t("draft.about"), adSource), jobField),
        pasteField,
        h("div", { class: "cv-grid" }, h("label", { class: "field" }, t("draft.cv"), f.cv), h("label", { class: "field" }, t("draft.answerIn"), f.language),
          h("label", { class: "field" }, t("draft.wordLimit"), f.limit)),
        h("p", { class: "muted small" }, t("draft.sameLanguage")),
        modeNote, h("div", null, draftBtn)),
      out));

    async function submit(event) {
      event.preventDefault();
      const body = { cv_id: Number(f.cv.value), question: f.question.value, word_limit: Number(f.limit.value),
                     language: f.language.value };
      if (adSource.value === "job" && f.job.value) body.job_id = Number(f.job.value);
      else body.ad_text = f.ad.value;
      draftBtn.disabled = true;
      out.replaceChildren(h("div", { class: "prep-progress", role: "status" }, h("strong", null, t("draft.drafting")),
        h("span", null, t("draft.drafting.help"))));
      try { show(await api("/api/draft", { method: "POST", body }), body.question, body.language); }
      catch (error) { out.replaceChildren(message(error.message, true)); }
      finally { draftBtn.disabled = false; }
    }

    function show(d, question, language) {
      const factText = Object.fromEntries(d.facts.map(fact => [fact.id, fact.text]));
      const supported = d.sentences.filter(s => s.status === "supported");
      const unsupported = d.sentences.length - supported.length;
      const editor = h("textarea", { rows: 7, class: "answer-text", lang: language, "aria-label": t("draft.editor") });
      editor.value = supported.map(s => s.text).join(" ");
      const counter = h("span", { class: "tag", role: "status" });
      const count = () => {
        const n = words(editor.value);
        counter.textContent = t("draft.words", { n, limit: d.word_limit }) + (n > d.word_limit ? `, ${t("draft.overLimit")}` : "");
        counter.className = "tag" + (n > d.word_limit ? " gap" : "");
      };
      const fit = () => { editor.style.height = "auto"; editor.style.height = `${editor.scrollHeight + 3}px`; };
      editor.addEventListener("input", () => { count(); fit(); });
      count();
      requestAnimationFrame(fit);
      const copy = h("button", { type: "button", onclick: async () => {
        try { await navigator.clipboard.writeText(editor.value); copy.textContent = t("common.copied"); }
        catch (e) { copy.textContent = t("common.copyManually"); }
      } }, t("draft.copy"));
      out.replaceChildren(
        h("p", { class: "overline" }, t("draft.answerTo")),
        h("h2", { class: "answer-question" }, question),
        d.ad_blockers.length ? h("p", { class: "msg" }, t("draft.blockers", { items: d.ad_blockers.join(", ") })) : "",
        h("div", { class: "answer-draft" },
          h("span", { class: "tag ai" }, d.notice ? t("prepare.writer.copy") : t("draft.fromCv")),
          editor),
        h("p", { class: "prep-check-tags" },
          h("span", { class: "tag strength" }, t("draft.supported", { n: supported.length, count: d.sentences.length })), counter),
        unsupported ? h("p", { class: "msg err" }, t("draft.leftOut", { count: unsupported })) : "",
        d.notice ? h("p", { class: "muted small" }, d.notice) : "",
        h("div", { class: "answer-tip" }, h("strong", null, t("draft.tip")),
          h("p", { class: "muted" }, t("draft.tip.text"))),
        h("div", { class: "row" }, copy),
        h("details", { class: "small" }, h("summary", null, t("prepare.checks.how")),
          h("ol", { class: "draft-sentences" }, d.sentences.map(s => h("li", { class: s.status },
            s.status === "unsupported" ? h("strong", null, t("prepare.checks.unsupported"), " ") : "", s.text,
            s.reasons.length ? h("ul", null, s.reasons.map(r => h("li", null, r))) : "",
            s.fact_ids.length ? h("div", { class: "muted" }, t("draft.fromYourCv"), " ",
              s.fact_ids.map(id => factText[id] ? `${id} “${factText[id]}”` : id).join(" · ")) : "")))));
    }
  },
});
