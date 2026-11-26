// Profile → Account: who you are, how far you've come (from your own jobs and tracker), and the settings.
import { api, getState, h, message, mountNav, register } from "../core.js";
import { dateTime, lang, t } from "../i18n.js";
import { languageSegmented, themeSegmented } from "../prefs-ui.js";

const LEVELS = ["none", "basic", "intermediate", "fluent"];
const SHORT_LEVEL = { none: "–", basic: "A2", intermediate: "B1", fluent: "C1" };
const levelName = level => t(`account.level.${LEVELS.includes(level) ? level : "none"}`);

function initials(user) {
  const words = String(user?.name || user?.email || "?").split(/[\s@._-]+/).filter(Boolean);
  return words.slice(0, 2).map(w => w[0].toUpperCase()).join("") || "?";
}

// One settings row: what it is, what it does now, and its control. A fold-out row opens its form below.
function settingRow(title, description, control, body, action = t("account.change")) {
  const row = h("div", { class: "setting" },
    h("div", { class: "setting-text" }, h("strong", null, title), h("span", { class: "muted small" }, description)),
    control || "");
  if (!body) return row;
  const details = h("details", { class: "setting-details" }, h("summary", { class: "setting" },
    h("div", { class: "setting-text" }, h("strong", null, title), h("span", { class: "muted small" }, description)),
    h("span", { class: "btn secondary small", "aria-hidden": "true" }, action)), body);
  return details;
}

register({
  id: "account",
  async render(main) {
    const state = await getState();
    const feedback = h("div", { "aria-live": "polite" });
    const [{ jobs }] = await Promise.all([api("/api/jobs?scope=mine")]);
    const checked = jobs.filter(j => j.fit).length;
    const sent = jobs.filter(j => ["Applied", "Interview", "Offer"].includes(j.status)).length;
    const interviews = jobs.filter(j => j.status === "Interview").length;
    const fieldName = f => (lang() === "fi" ? f.label_fi : f.label_en);
    const fieldNames = state.fields.filter(f => state.user_fields.includes(f.id)).map(fieldName);

    main.append(
      h("div", { class: "profile-head" },
        h("span", { class: "avatar profile-avatar", "aria-hidden": "true" }, initials(state.user)),
        h("div", null, h("h1", null, state.user.name), h("p", { class: "muted" }, state.user.email))),
      feedback);

    // ---- left: progress
    const progress = h("section", { class: "profile-progress", "aria-labelledby": "progress-title" },
      h("h2", { id: "progress-title", class: "visually-hidden" }, t("account.progress")),
      h("p", { class: "profile-mood" }, t("account.mood")),
      h("div", { class: "profile-blocks" },
        h("a", { class: "dash-block butter", href: "#/myjobs" }, h("span", { class: "dash-number" }, String(checked)),
          h("span", null, t("account.checked", { count: checked }))),
        h("a", { class: "dash-block cobalt-block", href: "#/tracker" }, h("span", { class: "dash-number" }, String(sent)),
          h("span", null, t("account.sent", { count: sent }) + (interviews ? `, ${t("account.interviews", { count: interviews })}` : ""))),
        h("div", { class: "dash-block coral" }, h("span", { class: "dash-number" }, SHORT_LEVEL[state.finnish_level] || "–"),
          h("span", null, t("account.finnishBlock", { level: levelName(state.finnish_level).toLowerCase() })))),
      h("a", { class: "profile-study", href: "#/study" },
        h("span", null, h("strong", null, t("account.study")),
          h("span", { class: "muted" }, t("account.study.text"))),
        h("span", { class: "btn secondary small", "aria-hidden": "true" }, t("account.open"))),
      h("p", { class: "muted small" }, t("account.private")));

    // ---- right: settings
    const fieldsFeedback = h("div", { "aria-live": "polite" });
    const fieldsForm = h("form", { class: "account-form", onsubmit: async event => {
      event.preventDefault();
      const fields = [...fieldsForm.querySelectorAll("input[name=fields]:checked")].map(input => input.value);
      if (!fields.length) {
        fieldsFeedback.replaceChildren(message(t("errors.fields.one"), true));
        return;
      }
      try {
        await api("/api/account/fields", { method: "POST", body: { fields, finnish_level: fieldsForm.elements.finnish_level.value } });
        await getState(true);
        await mountNav();          // pages tied to a field follow the chosen fields
        fieldsFeedback.replaceChildren(message(t("account.fields.saved")));
      } catch (error) { fieldsFeedback.replaceChildren(message(error.message, true)); }
    } },
      h("fieldset", null, h("legend", null, t("account.fields.legend")),
        h("div", { class: "field-checks" }, ...state.fields.map(field => h("label", { class: "check" },
          h("input", { type: "checkbox", name: "fields", value: field.id, checked: state.user_fields.includes(field.id) }),
          ` ${fieldName(field)}`)))),
      h("label", { class: "field" }, t("account.finnish"),
        h("select", { name: "finnish_level" }, LEVELS.map(value =>
          h("option", { value, selected: state.finnish_level === value }, levelName(value))))),
      h("p", { class: "muted small" }, t("account.finnish.help")),
      h("button", { type: "submit" }, t("account.fields.save")), fieldsFeedback);

    const aiFeedback = h("div", { "aria-live": "polite" });
    const aiText = on => (on ? t("account.ai.on") : t("account.ai.off"));
    const aiDescription = h("span", null, aiText(state.llm_opt_in));
    const aiToggle = h("input", { type: "checkbox", role: "switch", class: "switch", "aria-label": t("account.ai"), checked: state.llm_opt_in, onchange: async () => {
      try {
        const saved = await api("/api/account/ai", { method: "POST", body: { llm_opt_in: aiToggle.checked } });
        aiToggle.checked = saved.llm_opt_in;
        await getState(true);
        aiDescription.textContent = aiText(saved.llm_opt_in);
        aiFeedback.replaceChildren(message(saved.llm_opt_in ? t("account.ai.nowOn") : t("account.ai.nowOff")));
      } catch (error) {
        aiToggle.checked = !aiToggle.checked;
        aiFeedback.replaceChildren(message(error.message, true));
      }
    } });
    const aiRow = h("div", { class: "setting-block" },
      settingRow(t("account.ai"), aiDescription, aiToggle),
      h("details", { class: "small setting-more" }, h("summary", null, t("account.ai.what")),
        h("p", null, t("account.ai.details")),
        h("p", { class: "muted" }, state.llm.mode === "live" ? t("account.ai.live") : t("account.ai.mock"))),
      aiFeedback);

    // Preferences: the interface language and the theme. Each change applies at once; no save button.
    const preferences = h("div", { class: "setting-block preferences", role: "group", "aria-labelledby": "prefs-title" },
      h("div", { class: "setting-text" }, h("strong", { id: "prefs-title" }, t("prefs.title")),
        h("span", { class: "muted small" }, t("prefs.help"))),
      h("div", { class: "pref-controls" }, languageSegmented(), themeSegmented()));

    const deleteFeedback = h("div", { "aria-live": "polite" });
    const deleteForm = h("form", { class: "account-form", onsubmit: async event => {
      event.preventDefault();
      try {
        await api("/api/account/delete", { method: "POST", body: { confirm_email: deleteForm.elements.confirm_email.value } });
        window.location.reload();
      } catch (error) { deleteFeedback.replaceChildren(message(error.message, true)); }
    } },
      h("p", null, t("account.delete.text")),
      h("label", { class: "field" }, t("account.delete.confirm", { email: state.user.email }),
        h("input", { name: "confirm_email", type: "email", autocomplete: "off", required: true })),
      h("button", { type: "submit", class: "danger secondary" }, t("account.delete")), deleteFeedback);

    const settings = h("section", { class: "card profile-settings", "aria-labelledby": "settings-title" },
      h("h2", { id: "settings-title" }, t("account.settings")),
      preferences,
      h("div", { id: "profile-fields" }, settingRow(t("account.fields"),
        `${fieldNames.join(", ") || t("account.fields.none")} · ${t("account.finnishShort", { level: levelName(state.finnish_level) })}`, null, fieldsForm)),
      aiRow,
      settingRow(t("account.download"), t("account.download.text"),
        h("a", { class: "btn secondary small", href: "/api/account/export", download: "jobpult-account-data.json" }, t("account.download.button"))));

    if (state.user.is_admin) {
      const invitationList = h("div", { class: "invite-list" });
      const codeArea = h("div", { "aria-live": "polite" });
      const createInvite = h("button", { class: "small", onclick: async () => {
        createInvite.disabled = true;
        try {
          const invite = await api("/api/account/invitations", { method: "POST", body: {} });
          codeArea.replaceChildren(
            message(t("admin.invite.created", { when: dateTime(invite.expires_at) })),
            h("label", { class: "field" }, t("admin.invite.code"),
              h("input", { value: invite.code, readonly: true, "aria-label": t("admin.invite.newCode") })),
            h("button", { class: "secondary", onclick: async () => {
              try {
                await navigator.clipboard.writeText(invite.code);
                codeArea.prepend(message(t("admin.invite.copied")));
              } catch (error) {
                codeArea.prepend(message(t("admin.invite.copyFailed"), true));
              }
            } }, t("admin.invite.copy")));
          await loadInvitations();
        } catch (error) { codeArea.replaceChildren(message(error.message, true)); }
        finally {
          createInvite.disabled = false;
          createInvite.focus();
        }
      } }, t("admin.invite.create"));
      settings.append(h("div", { class: "setting-block" },
        settingRow(t("admin.invite"), t("admin.invite.text"), createInvite), codeArea, invitationList));
      async function loadInvitations() {
        try {
          const { invitations } = await api("/api/account/invitations");
          invitationList.replaceChildren(...(invitations.length
            ? invitations.map(invite => h("p", { class: "invite-row small" },
              h("strong", null, invite.used ? t("admin.invite.used") : new Date(invite.expires_at) < new Date() ? t("admin.invite.expired") : t("admin.invite.available")),
              ` · ${t("admin.invite.expires", { when: dateTime(invite.expires_at) })}`,
              invite.used_at ? ` · ${t("admin.invite.usedAt", { when: dateTime(invite.used_at) })}` : ""))
            : [h("p", { class: "muted small" }, t("admin.invite.none"))]));
        } catch (error) { invitationList.replaceChildren(message(error.message, true)); }
      }
      await loadInvitations();

      // Employer ads waiting for review (the public form at /employers.html); the ads stay in their own words
      const reviewList = h("div", { "aria-live": "polite" });
      settings.append(h("div", { class: "setting-block" },
        settingRow(t("admin.review"), h("span", null, t("admin.review.text.1"), " ",
          h("a", { href: "/employers.html" }, t("auth.postJob")), " ", t("admin.review.text.2")), null),
        reviewList));
      async function loadSubmissions() {
        try {
          const { submissions, keep_days } = await api("/api/admin/submissions");
          const pending = submissions.filter(s => s.status === "pending");
          const decide = (s, decision) => async () => {
            try {
              await api(`/api/admin/submissions/${s.id}`, { method: "POST", body: { decision } });
              await loadSubmissions();
            } catch (error) { reviewList.prepend(message(error.message, true)); }
          };
          reviewList.replaceChildren(...(pending.length ? pending.map(s => h("article", { class: "submission" },
            h("strong", null, `${s.data.title} · ${s.employer}`),
            h("span", { class: "muted small" }, [s.data.municipality || (s.data.work_mode === "remote" ? t("admin.review.remote") : t("admin.review.noTown")),
              t("admin.review.apply", { url: s.data.apply_url }),
              t("admin.review.contact", { contact: `${s.contact_name ? `${s.contact_name}, ` : ""}${s.contact_email}` }),
              t("admin.review.sent", { when: dateTime(s.created_at) })].join(" · ")),
            h("div", { class: "submission-text small" }, s.data.description),
            h("div", { class: "row" },
              h("button", { class: "small", onclick: decide(s, "approve") }, t("admin.review.approve")),
              h("button", { class: "small secondary danger", onclick: decide(s, "reject") }, t("admin.review.reject")))))
            : [h("p", { class: "muted small" }, t("admin.review.none", { days: keep_days }))]));
        } catch (error) { reviewList.replaceChildren(message(error.message, true)); }
      }
      await loadSubmissions();
    }

    const del = settingRow(t("account.delete"), state.user.is_admin ? t("account.delete.admin") : t("account.delete.member"),
      null, deleteForm, t("account.delete.action"));
    del.classList.add("is-danger");
    settings.append(del);
    settings.append(h("div", { class: "row" },
      h("button", { class: "secondary", onclick: async () => {
        try {
          await api("/api/auth/logout", { method: "POST", body: {} });
          window.location.reload();
        } catch (error) { feedback.replaceChildren(message(error.message, true)); }
      } }, t("account.signOut"))));

    main.append(h("div", { class: "profile-columns" }, progress, settings));
  },
});
