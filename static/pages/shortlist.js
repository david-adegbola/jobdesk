import { api, errorText, h, register, message, getState } from "../core.js";
import { finnishLabel, methodText, feedbackControls } from "../finnish.js";
import { t } from "../i18n.js";

// Hands one ad to the Draft page (sessionStorage, this tab only).
export const DRAFT_AD_KEY = "jobdesk:draft-ad";

// Skills from a CV's Skills field: "GIS: QGIS and map reading" -> ["QGIS", "map reading"].
// "Want to learn" rows are skipped: wanting a skill is not having it.
export function skillsFromCv(cv) {
  const rows = (cv?.content?.skills || "").split("\n").map(r => r.trim()).filter(Boolean);
  return rows.filter(r => !/^(want to learn|haluan oppia)\s*:/i.test(r))
    .flatMap(r => (r.includes(":") ? r.slice(r.indexOf(":") + 1) : r).split(/,| and | ja /))
    .map(s => s.trim()).filter(Boolean);
}

register({
  id: "shortlist",
  async render(main) {
    const state = await getState();
    const { cvs } = await api("/api/cvs");
    const out = h("div", { "aria-live": "polite" });
    const f = {};
    const source = h("select", { "aria-label": t("shortlist.source"), onchange: showSource },
      h("option", { value: "paste" }, t("shortlist.source.paste")), h("option", { value: "csv" }, t("shortlist.source.csv")),
      h("option", { value: "urls" }, t("shortlist.source.urls")));
    const pasteBox = h("label", { class: "field", style: "grid-column: 1 / -1" }, t("shortlist.ads"),
      f.ads = h("textarea", { rows: 12, placeholder: t("shortlist.ads.placeholder") }));
    const csvBox = h("label", { class: "field", style: "grid-column: 1 / -1", hidden: true }, t("shortlist.csv"),
      f.csv = h("input", { type: "file", accept: ".csv,text/csv" }));
    const urlBox = h("label", { class: "field", style: "grid-column: 1 / -1", hidden: true }, t("shortlist.urls"),
      f.urls = h("textarea", { rows: 5, placeholder: "https://…" }));
    function showSource() {
      pasteBox.hidden = source.value !== "paste";
      csvBox.hidden = source.value !== "csv";
      urlBox.hidden = source.value !== "urls";
    }
    const cvPicker = h("select", { onchange: () => { f.skills.value = skillsFromCv(cvs.find(c => String(c.id) === cvPicker.value)).join(", "); } },
      h("option", { value: "" }, t("shortlist.skills.type")), cvs.map(cv => h("option", { value: cv.id }, cv.title)));
    f.skills = h("textarea", { rows: 2, placeholder: t("shortlist.skills.placeholder") });
    if (cvs.length) { cvPicker.value = String(cvs[0].id); f.skills.value = skillsFromCv(cvs[0]).join(", "); }

    main.append(h("div", { class: "page-head" }, h("div", null,
        h("h1", null, t("shortlist.title.1"), h("span", { class: "serif" }, t("shortlist.title.2"))),
        h("p", { class: "muted" }, t("shortlist.lede")))),
      state.llm.mode === "live" ? "" : h("p", { class: "muted small" }, t("shortlist.noAi")),
      h("form", { class: "card grid", onsubmit: submit },
        h("label", { class: "field" }, t("shortlist.adsFrom"), source), pasteBox, csvBox, urlBox,
        h("label", { class: "field" }, t("shortlist.skillsFrom"), cvPicker),
        h("label", { class: "field", style: "grid-column: 1 / -1" }, t("shortlist.mySkills"), f.skills),
        h("p", { class: "muted small", style: "grid-column: 1 / -1" },
          t("shortlist.yourFinnish", { level: t(`account.level.${state.finnish_level}`) })),
        h("div", null, h("button", { type: "submit" }, t("shortlist.check")))),
      out);

    async function submit(event) {
      event.preventDefault();
      const body = { skills: f.skills.value.split(",").map(s => s.trim()).filter(Boolean).slice(0, 30) };
      if (source.value === "csv") {
        if (!f.csv.files[0]) return out.replaceChildren(message(t("shortlist.chooseCsv"), true));
        body.csv_text = await f.csv.files[0].text();
      } else if (source.value === "urls") body.urls_text = f.urls.value;
      else body.ads_text = f.ads.value;
      out.replaceChildren(h("p", { class: "muted", role: "status" }, t("shortlist.checking")));
      try { show(await api("/api/shortlist", { method: "POST", body })); }
      catch (error) { out.replaceChildren(message(error.message, true)); }
    }

    function show(result) {
      const errors = result.errors.length ? h("div", { class: "msg err", role: "alert" },
        h("p", null, t("shortlist.skipped")), h("ul", null, result.errors.map(e => h("li", null, `${e.item}: ${errorText(e)}`)))) : "";
      if (!result.rows.length) return out.replaceChildren(errors);
      const hide = h("input", { type: "checkbox", onchange: () => {
        for (const row of list.children) row.hidden = hide.checked && row.dataset.level === "required";
      } });
      // Ranked rows: the rank, the ad, what it says about Finnish (with the sentence and "Was this right?"),
      // and how many of your skills it mentions. The quoted sentence stays in the ad's own words.
      const list = h("ol", { class: "job-list shortlist-list" }, result.rows.map((row, i) => {
        const fin = row.finnish;
        const [label, cls] = finnishLabel(fin.level);
        return h("li", { class: "job-card", "data-level": fin.level },
          h("span", { class: "rank", "aria-label": t("shortlist.rank", { n: i + 1 }) }, String(i + 1)),
          h("div", { class: "job-main" },
            h("h3", null, row.url ? h("a", { href: row.url, target: "_blank", rel: "noopener" }, row.title) : row.title),
            h("p", { class: "job-tags" }, h("span", { class: cls }, label),
              row.matched_skills.length ? h("span", { class: "tag strength" }, `✓ ${row.matched_skills.slice(0, 4).join(", ")}`) : "",
              h("span", { class: "tag" }, t("shortlist.skillScore", { percent: row.skill_score }))),
            fin.evidence?.length ? h("p", { class: "shortlist-quote" }, h("q", null, fin.evidence[0])) : "",
            fin.explanation_en ? h("p", { class: "small muted", lang: "en" }, fin.explanation_en) : "",
            h("div", { class: "small muted" }, methodText(fin.method), " ", feedbackControls(fin, null))),
          h("div", { class: "job-actions" }, h("button", { class: "secondary small", type: "button", onclick: () => {
            try { sessionStorage.setItem(DRAFT_AD_KEY, JSON.stringify({ title: row.title, text: row.ad_text })); } catch (e) { /* storage blocked */ }
            location.hash = "#/draft";
          } }, t("page.draft"))));
      }));
      out.replaceChildren(errors,
        h("div", { class: "row" }, h("h2", { class: "shortlist-title" }, t("shortlist.ranked", { count: result.rows.length })),
          h("label", { class: "check" }, hide, " ", t("shortlist.hideRequired"))),
        list,
        h("p", { class: "muted small" }, t("shortlist.order"),
          result.finnish_level === "fluent" ? ` ${t("shortlist.order.fluent")}` : "", t("shortlist.order.rest")));
    }
  },
});
