// Shared by the Jobs and Shortlist pages: how a Finnish level is shown, and the "Was this right?" buttons.
// The quoted sentence from the ad is never translated: it is the ad's own wording.
import { api, h } from "./core.js";
import { t } from "./i18n.js";

// The words carry the meaning; the colour only repeats it.
const CLASSES = { required: "tag bad", preferred: "tag warn", not_needed: "tag new", unclear: "tag" };
export const LEVELS = Object.keys(CLASSES);

// [text, classes] for a Finnish level, in the interface language
export const finnishLabel = level => (CLASSES[level] ? [t(`finnish.${level}`), CLASSES[level]] : [t("finnish.unclear"), CLASSES.unclear]);

// How the level was found, or "" when there is nothing to judge
export const methodText = method => (["llm", "baseline_v1", "mock"].includes(method) ? t(`finnish.method.${method}`) : "");

// "Was this right?" Yes / No. On No, the student picks what the ad really says. Only the level shown,
// the vote, the correction and the quoted sentence are stored, for measuring accuracy in the pilot.
export function feedbackControls(fin, jobId) {
  const box = h("div", { class: "small feedback" });
  async function send(vote, correct) {
    try {
      await api("/api/finnish/feedback", { method: "POST", body: {
        level_shown: fin.level, vote, correct_level: correct || "", method: fin.method,
        evidence: (fin.evidence || [])[0] || "", job_id: jobId ?? null } });
      box.replaceChildren(t("finnish.thanks"));
    } catch (error) { box.replaceChildren(error.message); }
  }
  function askWhatItSays() {
    const choice = h("select", { "aria-label": t("finnish.whatItSaysLabel") },
      h("option", { value: "" }, t("finnish.whatItSays")),
      LEVELS.filter(level => level !== fin.level).map(level => h("option", { value: level }, t(`finnish.${level}`))));
    box.replaceChildren(choice, " ", h("button", { type: "button", class: "link small", onclick: () => send("wrong", choice.value) }, t("finnish.send")));
    choice.focus();
  }
  if (!methodText(fin.method)) return box;        // nothing to judge (for example an empty ad)
  box.append(t("finnish.wasRight"), " ",
    h("button", { type: "button", class: "link small", onclick: () => send("right") }, t("common.yes")), " ",
    h("button", { type: "button", class: "link small", onclick: askWhatItSays }, t("common.no")));
  return box;
}
