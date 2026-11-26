import { api, h, register, message } from "../core.js";
import { lang, t } from "../i18n.js";

// Hands an unsaved CV draft to the My CVs page, which opens it in the editor.
export const DRAFT_KEY = "jobdesk:cv-draft";

// Role types and skills come from fields/*.json with English and Finnish names; the study hints are English only
const named = item => (lang() === "fi" && item.label_fi) || item.label;

function skillList(items, cls, empty) {
  if (!items.length) return h("p", { class: "muted small" }, empty);
  return h("ul", { class: "skill-list" }, items.map(s => h("li", null,
    h("span", { class: "skill-line" }, h("span", { class: "tag " + cls }, named(s)),
      h("span", { class: "muted small nowrap" }, t("study.ads", { count: s.jobs, percent: s.percent }))),
    s.hint ? h("span", { class: "muted small", lang: "en" }, s.hint) : "")));
}

register({
  id: "study",
  async render(main) {
    const d = await api("/api/skills");
    const status = h("div", { role: "status" });
    main.append(h("div", { class: "page-head" }, h("div", null,
      h("h1", null, t("study.title.1"), h("span", { class: "serif" }, t("study.title.2"))),
      h("p", { class: "muted" }, t("study.lede", { jobs: d.total_jobs, count: d.cv_count }), " ", t("study.lede.how")))),
      h("p", { class: "muted small" }, t("study.withText", { count: d.jobs_with_ad_text }), " ", t("study.withText.more")),
      d.cv_count ? "" : h("p", null, t("study.noCv"), " ", h("a", { href: "#/cvs" }, t("start.cv.link")), " ", t("study.noCv.after")),
      status);

    async function startCv(role, button) {
      button.disabled = true;
      try {
        const { cv } = await api(`/api/skills/draft/${encodeURIComponent(role.id)}`);
        try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(cv)); }
        catch (error) { throw new Error(t("study.storageBlocked")); }
        location.hash = "#/cvs";
      } catch (err) {
        status.replaceChildren(message(err.message, true));
        button.disabled = false;
      }
    }

    if (!d.role_types.length) {
      main.append(h("div", { class: "empty-state" }, h("p", { class: "empty-title" }, t("study.empty")),
        h("p", null, t("study.empty.save"), " ", h("a", { href: "#/jobs" }, t("page.jobs")), " ", t("study.empty.after"))));
      return;
    }
    for (const role of d.role_types) {
      const button = h("button", { type: "button" }, t("study.startCv"));
      button.addEventListener("click", () => startCv(role, button));
      main.append(h("section", { class: "card study-role", "aria-labelledby": `role-${role.id}` },
        h("div", { class: "study-head" },
          h("h2", { id: `role-${role.id}` }, named(role)),
          h("p", { class: "muted small" },
            t("study.jobs", { count: role.jobs }) +
            (role.internships ? `, ${t("study.internships", { count: role.internships })}` : "") +
            ` · ${t("study.fullAds", { count: role.with_ad_text })}`)),
        h("div", { class: "study-cols" },
          h("div", { class: "study-col next" }, h("h3", null, t("study.next")),
            skillList(role.study, "gap", d.cv_count ? t("study.next.none") : t("study.next.noText"))),
          h("div", { class: "study-col have" }, h("h3", null, t("study.have")),
            skillList(role.have, "strength", t("study.have.none")))),
        h("p", { class: "muted small" }, t("study.examples"), " ",
          ...role.examples.flatMap((job, i) => [i ? "; " : "",
            job.url ? h("a", { href: job.url, target: "_blank", rel: "noopener" }, job.title) : job.title])),
        h("div", { class: "row" }, button,
          h("span", { class: "muted small" }, role.closest_cv
            ? t("study.startsFrom", { title: role.closest_cv.title }) : t("study.startsEmpty")))));
    }
  },
});
