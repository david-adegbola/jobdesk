import { api, getState, h } from "./core.js";
import { t } from "./i18n.js";

// First-login setup: shown until the member has chosen fields and has at least one CV.
export async function gettingStarted() {
  const [state, { cvs }] = await Promise.all([getState(), api("/api/cvs")]);
  const hasFields = Array.isArray(state.preferences.fields) && state.preferences.fields.length > 0;
  if (hasFields && cvs.length) return "";
  const step = (done, text, link, label) => h("li", null, done ? "✓ " : "", text, " ",
    done ? h("span", { class: "muted small" }, t("start.done")) : h("a", { href: link }, label));
  return h("section", { class: "card", "aria-labelledby": "getting-started" },
    h("h2", { id: "getting-started" }, t("start.title")),
    h("ol", null,
      step(hasFields, t("start.fields"), "#/account", t("start.fields.link")),
      step(cvs.length > 0, t("start.cv"), "#/cvs", t("start.cv.link")),
      step(false, t("start.shortlist"), "#/shortlist", t("start.shortlist.link"))));
}
