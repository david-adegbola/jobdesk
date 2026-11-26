// The public pages (/jobs, /job/<id>, /privacy: written by public.py): the EN · FI and theme buttons in the
// header, and the page frame (navigation, footer, sign-in link) in the visitor's language. The listings and the
// privacy notice themselves are written on the server in English.
import { onLanguageChange, t } from "./i18n.js";
import { placeToggles } from "./prefs-ui.js";
import { onThemeChange } from "./theme.js";

function draw() {
  for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll("[data-i18n-label]")) el.setAttribute("aria-label", t(el.dataset.i18nLabel));
  const actions = document.querySelector("header.top .top-actions");
  if (actions) placeToggles(actions.querySelector(".public-prefs"), actions, true);
}

draw();
onLanguageChange(draw);
onThemeChange(draw);
