// The language and theme controls. Account → Preferences uses the segmented ones (radio groups that apply
// at once); signed-out pages use the compact "EN · FI" toggle and one theme button.
// Language names are always shown in their own language ("English", "Suomi"), with a matching lang attribute.
import { h } from "./dom.js";
import { LANGUAGES, lang, setLanguage, t } from "./i18n.js";
import { THEMES, currentTheme, isDark, setTheme } from "./theme.js";

// name stays the same across redraws, so focus can return to the same option after a language switch
function segmented(name, legend, options, checked, onPick) {
  return h("fieldset", { class: "segmented pref-segmented" },
    h("legend", null, legend),
    ...options.map(([value, text, attrs = {}]) => h("label", null,
      h("input", { type: "radio", name, value, checked: value === checked, onchange: () => onPick(value) }),
      h("span", attrs, text))));
}

export const languageSegmented = () => segmented("pref-language", t("prefs.language"),
  LANGUAGES.map(([code, name]) => [code, name, { lang: code }]), lang(), code => setLanguage(code));

export const themeSegmented = () => segmented("pref-theme", t("prefs.theme"),
  THEMES.map(choice => [choice, t(`prefs.theme.${choice}`)]), currentTheme(), choice => setTheme(choice));

// Draw the toggles again (after a language or theme change) in place of old, or into parent when there are none
// yet; keyboard focus stays on the same button.
export function placeToggles(old, parent, prepend = false) {
  const focused = old?.contains(document.activeElement) ? document.activeElement : null;
  const fresh = compactToggles();
  if (old) old.replaceWith(fresh);
  else if (parent) prepend ? parent.prepend(fresh) : parent.append(fresh);
  if (focused) (focused.classList.contains("theme-toggle") ? fresh.querySelector(".theme-toggle")
    : fresh.querySelector(`.lang-toggle button[lang="${focused.getAttribute("lang")}"]`))?.focus();
  return fresh;
}

// "EN · FI" and a sun/moon button, for the public header and the sign-in page
export function compactToggles() {
  const langs = h("div", { class: "lang-toggle", role: "group", "aria-label": t("prefs.language") },
    ...LANGUAGES.flatMap(([code, name], i) => [
      i ? h("span", { "aria-hidden": "true" }, "·") : "",
      h("button", { type: "button", lang: code, "aria-label": name, "aria-pressed": String(code === lang()),
        onclick: () => setLanguage(code) }, code.toUpperCase())]));
  const dark = isDark();
  const theme = h("button", { type: "button", class: "theme-toggle",
    "aria-label": dark ? t("prefs.theme.toLight") : t("prefs.theme.toDark"),
    title: dark ? t("prefs.theme.toLight") : t("prefs.theme.toDark"),
    onclick: () => { setTheme(isDark() ? "light" : "dark"); } });
  // A moon in light mode (go dark), a sun in dark mode (go light)
  theme.innerHTML = dark
    ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
    : '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>';
  return h("div", { class: "public-prefs" }, langs, theme);
}
