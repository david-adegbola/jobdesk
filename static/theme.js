// Theme: System (follows the device), Light or Dark. The choice is kept in this browser and, when signed in,
// on the account (core.js saves it there). The inline script in each page's <head> applies the stored choice
// before the first paint; this module applies later changes. style.css does the rest with light-dark().
import { store } from "./storage.js";

export const THEMES = ["system", "light", "dark"];
const BAR = { light: "#FBF7EF", dark: "#12110D" };      // the browser bar colour, as in the theme-color meta tags
const listeners = new Set();

export function currentTheme() {
  const saved = store("theme");
  return THEMES.includes(saved) ? saved : "system";
}

export function applyTheme(choice) {
  const root = document.documentElement;
  if (choice === "light" || choice === "dark") root.dataset.theme = choice;
  else delete root.dataset.theme;
  // The pages carry two theme-color tags, light first: System lets the media queries pick, a choice pins both
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta, i) => {
    const scheme = i === 0 ? "light" : "dark";
    if (choice === "light" || choice === "dark") {
      meta.removeAttribute("media");
      meta.content = BAR[choice];
    } else {
      meta.media = `(prefers-color-scheme: ${scheme})`;
      meta.content = BAR[scheme];
    }
  });
}

// local: true when the choice came from the account (don't send it back)
export function setTheme(choice, { local = false } = {}) {
  if (!THEMES.includes(choice)) return;
  store("theme", choice === "system" ? null : choice);
  applyTheme(choice);
  for (const fn of listeners) fn(choice, { local });
}

export const onThemeChange = fn => listeners.add(fn);

// Whether the page is dark right now (for the public pages' single theme button)
export const isDark = () => {
  const t = currentTheme();
  return t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
};
