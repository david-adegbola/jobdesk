import { api, getState, h } from "./core.js";
import { t } from "./i18n.js";

// Compact, dismissible reminder shown on Home only when a member skipped creating a CV during onboarding.
export async function gettingStarted() {
  const [state, { cvs }] = await Promise.all([getState(), api("/api/cvs")]);
  if (state.user?.is_admin || cvs.length || state.onboarding?.cv_reminder_dismissed) return "";
  const card = h("section", { class: "card cv-prompt", "aria-labelledby": "cv-prompt-title" },
    h("img", { src: "/static/brand/pult-cv.svg", width: 64, height: 64, alt: "", class: "cv-prompt-art" }),
    h("div", { class: "cv-prompt-body" },
      h("h2", { id: "cv-prompt-title" }, t("start.cvPrompt.title")),
      h("p", { class: "muted small" }, t("start.cvPrompt.text"))),
    h("div", { class: "cv-prompt-actions" },
      h("a", { class: "btn small", href: "#/cvs" }, t("start.cv.link")),
      h("button", { type: "button", class: "secondary small", onclick: async () => {
        card.remove();
        try {
          await api("/api/account/onboarding", { method: "POST", body: { cv_reminder_dismissed: true } });
          await getState(true);
        } catch {}
      } }, t("start.cvPrompt.dismiss"))));
  return card;
}
