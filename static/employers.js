// The public "Post a job" form (employers.html). No account: the ad waits for an administrator's approval.
// The page follows the visitor's language and theme (the EN · FI and theme buttons in its header).
import { errorText, h, message } from "./core.js";
import { pairs } from "./labels.js";
import { lang, onLanguageChange, t } from "./i18n.js";
import { placeToggles } from "./prefs-ui.js";
import { onThemeChange } from "./theme.js";

async function getJSON(path, options) {
  const res = await fetch(path, { headers: { "Content-Type": "application/json", "Accept-Language": lang() }, ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errorText(data, res.status));
  return data;
}

const field = (label, input, hint) => h("label", { class: "field" }, label, input, hint ? h("span", { class: "muted small" }, hint) : "");
const checks = (name, items) => h("div", { class: "field-checks" }, ...items.map(([value, text]) =>
  h("label", { class: "check" }, h("input", { type: "checkbox", name, value }), ` ${text}`)));
const fieldset = (legend, ...children) => h("fieldset", { class: "card employer-section" }, h("legend", null, legend), ...children);
const select = (name, options, blank = t("employer.notStated")) =>
  h("select", { name }, h("option", { value: "" }, blank), ...options.map(([v, text]) => h("option", { value: v }, text)));
const placeName = (r, other) => (r.en === r[other] ? r.en : lang() === "fi" ? r.fi : `${r.en} (${r.fi})`);
const languageLevels = () => [["required", t("employer.lang.required")], ["preferred", t("employer.lang.preferred")],
  ["not_needed", t("employer.lang.notNeeded")]];

function townSelect(options) {
  const byRegion = new Map(options.regions.map(r => [r.code, []]));
  for (const m of options.municipalities) byRegion.get(m.region)?.push(m);
  return h("select", { name: "municipality_code" }, h("option", { value: "" }, t("employer.town.none")),
    ...options.regions.map(r => h("optgroup", { label: placeName(r, "fi") },
      ...byRegion.get(r.code).map(m => h("option", { value: m.code }, m.fi === m.sv ? m.fi : `${m.fi} (${m.sv})`)))));
}

function render(root, options) {
  const feedback = h("div", { "aria-live": "polite" });
  const asap = h("input", { type: "checkbox", name: "asap" });
  const form = h("form", { class: "employer-form", novalidate: true, onsubmit: async event => {
    event.preventDefault();
    const data = new FormData(form);
    const all = name => data.getAll(name);
    const num = name => (data.get(name) === "" ? null : Number(data.get(name)));
    const flag = name => (data.get(name) === "" ? null : data.get(name) === "yes");
    const body = {
      title: data.get("title"), employer: data.get("employer"), description: data.get("description"),
      apply_url: data.get("apply_url"), fields: all("fields"), municipality_code: data.get("municipality_code"),
      work_mode: data.get("work_mode") || "", levels: all("levels"), employment_types: all("employment_types"),
      deadline: data.get("deadline"), start_date: asap.checked ? "asap" : data.get("start_date"),
      salary_min: num("salary_min"), salary_max: num("salary_max"), salary_period: data.get("salary_period"),
      tes: data.get("tes"), paid: flag("paid"), internship_credits: num("internship_credits"),
      combinable_with_studies: data.get("combinable_with_studies") ? true : null,
      lang_fi: data.get("lang_fi"), lang_en: data.get("lang_en"), lang_sv: data.get("lang_sv"),
      permits: all("permits"), employer_sector: data.get("employer_sector"),
      contact_name: data.get("contact_name"), contact_email: data.get("contact_email"),
      consent: data.get("consent") === "on", website: data.get("website"),
    };
    const button = form.querySelector("button[type=submit]");
    button.disabled = true;
    feedback.replaceChildren();
    try {
      const result = await getJSON("/api/employers/jobs", { method: "POST", body: JSON.stringify(body) });
      root.replaceChildren(h("section", { class: "card" }, h("h2", { tabindex: "-1" }, t("employer.thanks")), message(errorText(result)),
        h("p", null, h("a", { href: "/employers.html" }, t("employer.another")))));
      root.querySelector("h2").focus?.();
    } catch (error) {
      feedback.replaceChildren(message(error.message, true));
      button.disabled = false;
    }
  } },
    fieldset(t("employer.section.job"),
      field(t("employer.title"), h("input", { name: "title", required: true, maxlength: 150, autocomplete: "off" })),
      field(t("employer.employer"), h("input", { name: "employer", required: true, maxlength: 120, autocomplete: "organization" })),
      h("div", { class: "field" }, h("span", null, t("employer.fields")),
        checks("fields", options.fields.map(f => [f.id, lang() === "fi" ? f.fi : `${f.en} (${f.fi})`]))),
      field(t("employer.description"), h("textarea", { name: "description", required: true, rows: 10, maxlength: 20000 }),
        t("employer.description.hint")),
      field(t("employer.apply"), h("input", { name: "apply_url", required: true, maxlength: 500, inputmode: "url" }),
        t("employer.apply.hint"))),
    fieldset(t("employer.section.place"),
      field(t("employer.town"), townSelect(options)),
      field(t("employer.mode"), select("work_mode", pairs("mode"))),
      h("div", { class: "field" }, h("span", null, t("employer.level")), checks("levels", pairs("level"))),
      h("div", { class: "field" }, h("span", null, t("employer.type")), checks("employment_types", pairs("employment"))),
      h("div", { class: "two-col" },
        field(t("employer.deadline"), h("input", { name: "deadline", type: "date" }), t("employer.deadline.hint")),
        h("div", { class: "field" }, h("span", null, t("employer.start")), h("input", { name: "start_date", type: "date", "aria-label": t("employer.start") }),
          h("label", { class: "check" }, asap, " ", t("employer.asap")))),
      field(t("employer.sector"), select("employer_sector", pairs("sector")))),
    fieldset(t("employer.section.pay"),
      h("div", { class: "two-col" },
        field(t("employer.payFrom"), h("input", { name: "salary_min", type: "number", min: 1, step: "0.01", inputmode: "decimal" })),
        field(t("employer.payTo"), h("input", { name: "salary_max", type: "number", min: 1, step: "0.01", inputmode: "decimal" }))),
      field(t("employer.per"), select("salary_period", pairs("period").map(([v, text]) => [v, text.replace("/ ", "")]), t("employer.choose"))),
      field(t("employer.tes"), h("input", { name: "tes", maxlength: 80 }), t("employer.tes.hint")),
      h("div", { class: "two-col" },
        field(t("employer.paid"), select("paid", [["yes", t("employer.paid.yes")], ["no", t("employer.paid.no")]])),
        field(t("employer.credits"), h("input", { name: "internship_credits", type: "number", min: 1, max: 60 }))),
      h("label", { class: "check" }, h("input", { type: "checkbox", name: "combinable_with_studies" }), " ", t("discover.withStudiesFilter"))),
    fieldset(t("employer.section.languages"),
      h("p", { class: "muted small" }, t("employer.languages.help")),
      h("div", { class: "two-col" },
        field(t("employer.lang.fi"), select("lang_fi", languageLevels())),
        field(t("employer.lang.en"), select("lang_en", languageLevels()))),
      field(t("employer.lang.sv"), select("lang_sv", languageLevels())),
      h("div", { class: "field" }, h("span", null, t("employer.permits")), checks("permits", pairs("permit")))),
    fieldset(t("employer.section.contact"),
      h("div", { class: "two-col" },
        field(t("employer.contactName"), h("input", { name: "contact_name", maxlength: 100, autocomplete: "name" })),
        field(t("employer.contactEmail"), h("input", { name: "contact_email", type: "email", required: true, maxlength: 254, autocomplete: "email" }))),
      h("p", { class: "muted small" }, t("employer.contact.help"))),
    h("label", { class: "visually-hidden", "aria-hidden": "true" }, "Website",
      h("input", { name: "website", tabindex: "-1", autocomplete: "off" })),
    h("label", { class: "check consent" }, h("input", { type: "checkbox", name: "consent", required: true }), " ", t("employer.consent")),
    feedback,
    h("div", { class: "row" }, h("button", { type: "submit" }, t("employer.send"))));
  root.replaceChildren(form);
}

// What has been typed, so a language switch redraws the form without losing it
function remember(form) {
  if (!form) return null;
  return [...form.elements].filter(el => el.name).map(el => [el.name, el.type, el.value, el.checked]);
}
function restore(form, saved) {
  if (!form || !saved) return;
  for (const [name, type, value, checked] of saved) {
    const el = type === "checkbox" || type === "radio"
      ? form.querySelector(`[name="${name}"][value="${CSS.escape(value)}"]`) : form.elements[name];
    if (!el) continue;
    if (type === "checkbox" || type === "radio") el.checked = checked;
    else el.value = value;
  }
}

// The page's own words (employers.html marks them with data-i18n) and the header controls
function translatePage() {
  document.title = `${t("employer.pageTitle")} · Jobpult`;
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("employer.meta"));
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", t(el.dataset.i18nLabel));
  const header = document.querySelector("header.top");
  placeToggles(header.querySelector(".public-prefs"), header);
}

const root = document.getElementById("employer-form");
let options = null;
translatePage();
getJSON("/api/employers/options").then(o => { options = o; render(root, options); })
  .catch(error => root.replaceChildren(message(t("employer.loadFailed", { error: error.message }), true)));

onLanguageChange(() => {
  translatePage();
  if (!options || !root.querySelector("form")) return;
  const saved = remember(root.querySelector("form"));
  render(root, options);
  restore(root.querySelector("form"), saved);
});
onThemeChange(() => translatePage());
