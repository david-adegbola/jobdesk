// Admin CV Studio (#/cvstudio): connect GitHub CV repository, sync & version source CVs,
// review automatic CV recommendations for saved jobs, edit/approve tailored drafts, and export PDF/DOCX.
import { api, h, message, register } from "../core.js";
import { dateTime, t } from "../i18n.js";

function actionBadge(action) {
  if (action === "use_existing") return h("span", { class: "tag new" }, t("cvstudio.action.use"));
  if (action === "tailor_existing") return h("span", { class: "tag ai" }, t("cvstudio.action.tailor"));
  if (action === "create_new") return h("span", { class: "tag warn" }, t("cvstudio.action.create"));
  return "";
}

register({
  id: "cvstudio",
  adminOnly: true,
  async render(main) {
    const feedback = h("div", { "aria-live": "polite" });
    const body = h("div", { class: "studio-wrap" });

    main.replaceChildren(
      h("header", { class: "page-head" },
        h("div", null,
          h("h1", null, t("cvstudio.title")),
          h("p", { class: "muted" }, t("cvstudio.lede")))),
      feedback,
      body);

    async function load() {
      const data = await api("/api/admin/cv-studio", { fresh: true });
      draw(data);
    }

    function draw(data) {
      const repo = data.repo;
      const counts = data.counts || {};

      // ---- 1. Overview counters
      const stats = h("section", { class: "studio-stats" },
        h("div", { class: "studio-stat" }, h("strong", null, String(counts.indexed_cvs || 0)), h("span", { class: "muted small" }, t("cvstudio.stat.indexed"))),
        h("div", { class: "studio-stat" }, h("strong", null, String(counts.awaiting_analysis || 0)), h("span", { class: "muted small" }, t("cvstudio.stat.awaitingAnalysis"))),
        h("div", { class: "studio-stat" }, h("strong", null, String(counts.awaiting_approval || 0)), h("span", { class: "muted small" }, t("cvstudio.stat.awaitingApproval"))),
        h("div", { class: "studio-stat" }, h("strong", null, String(counts.approved || 0)), h("span", { class: "muted small" }, t("cvstudio.stat.approved"))));

      // ---- 2. Connected GitHub CV repository
      const repoFeedback = h("div", { "aria-live": "polite" });
      const repoInput = h("input", { name: "repo", value: repo?.repo || "", placeholder: t("cvstudio.repo.placeholder"), required: true });
      const branchInput = h("input", { name: "branch", value: repo?.branch || "main", placeholder: t("cvstudio.repo.branchPlaceholder") });
      const tokenInput = h("input", { name: "token", type: "password", autocomplete: "off", placeholder: t("cvstudio.repo.tokenPlaceholder") });
      const tokenNote = data.token_source === "env" ? t("cvstudio.repo.tokenEnv")
        : data.token_source === "saved" ? t("cvstudio.repo.tokenSaved")
        : t("cvstudio.repo.tokenNone");

      const repoForm = h("form", {
        class: "studio-repo-form",
        onsubmit: async e => {
          e.preventDefault();
          repoFeedback.replaceChildren();
          const payload = { repo: repoInput.value.trim(), branch: branchInput.value.trim() || "main" };
          if (tokenInput.value.trim()) payload.token = tokenInput.value.trim();
          try {
            await api("/api/admin/cv-repo", { method: "POST", body: payload });
            tokenInput.value = "";
            repoFeedback.replaceChildren(message(t("cvstudio.repo.saved")));
            await load();
          } catch (err) { repoFeedback.replaceChildren(message(err.message, true)); }
        },
      },
        h("div", { class: "studio-repo-grid" },
          h("label", { class: "field" }, t("cvstudio.repo.name"), repoInput),
          h("label", { class: "field" }, t("cvstudio.repo.branch"), branchInput),
          h("label", { class: "field" }, t("cvstudio.repo.token"), tokenInput)),
        h("p", { class: "muted small" }, tokenNote),
        h("div", { class: "row" },
          h("button", { type: "submit", class: "small" }, repo ? t("cvstudio.repo.update") : t("cvstudio.repo.connect")),
          repo ? h("button", {
            type: "button",
            class: "secondary small",
            onclick: async e => {
              e.target.disabled = true;
              repoFeedback.replaceChildren(message(t("cvstudio.repo.syncing")));
              try {
                const res = await api("/api/admin/cv-repo/sync", { method: "POST", body: {} });
                repoFeedback.replaceChildren(message(t("cvstudio.repo.synced", { indexed: res.indexed, updated: res.updated })));
                await load();
              } catch (err) {
                repoFeedback.replaceChildren(message(err.message, true));
                e.target.disabled = false;
              }
            },
          }, t("cvstudio.repo.syncNow")) : "",
          repo ? h("button", {
            type: "button",
            class: "secondary danger small",
            onclick: async () => {
              await api("/api/admin/cv-repo/disconnect", { method: "POST", body: {} });
              await load();
            },
          }, t("cvstudio.repo.disconnect")) : ""));

      const syncMeta = repo ? h("p", { class: "muted small" }, [
        repo.last_synced_at ? t("cvstudio.repo.lastSync", { when: dateTime(repo.last_synced_at) }) : t("cvstudio.repo.neverSynced"),
        repo.last_commit ? ` · ${repo.last_commit.slice(0, 7)}` : "",
        repo.last_error ? ` · ${repo.last_error}` : "",
      ].join("")) : "";

      const repoCard = h("section", { class: "card studio-card" },
        h("h2", null, t("cvstudio.repo.title")),
        syncMeta,
        repoForm,
        repoFeedback);

      // ---- 3. Saved jobs & intelligent CV recommendations
      const jobCards = data.jobs.length ? data.jobs.map(item => {
        const rec = item.recommendation;
        const reasoning = rec?.reasoning || {};
        const cardFeedback = h("div", { "aria-live": "polite" });
        const statusTag = rec?.status === "approved"
          ? h("span", { class: "tag new" }, t("cvstudio.status.approved"))
          : rec?.status === "ready"
            ? h("span", { class: "tag ai" }, t("cvstudio.status.ready"))
            : rec?.status === "analyzing" || rec?.status === "pending"
              ? h("span", { class: "tag warn" }, t("cvstudio.status.analyzing"))
              : rec?.status === "failed"
                ? h("span", { class: "tag bad" }, t("cvstudio.status.failed"))
                : h("span", { class: "tag" }, t("cvstudio.status.none"));

        const analyzeBtn = h("button", {
          type: "button",
          class: "secondary small",
          onclick: async e => {
            e.target.disabled = true;
            cardFeedback.replaceChildren(message(t("cvstudio.analyzing")));
            try {
              await api(`/api/admin/cv-match/${item.job_id}`, { method: "POST", body: { sync: true } });
              await load();
            } catch (err) {
              cardFeedback.replaceChildren(message(err.message, true));
              e.target.disabled = false;
            }
          },
        }, rec ? t("cvstudio.reanalyze") : t("cvstudio.analyze"));

        const editableCv = item.draft_cv || (item.recommended_cv && data.source_cvs.find(c => c.id === item.recommended_cv.id));
        const reviewPanel = rec && rec.status !== "pending" && rec.status !== "analyzing" ? (() => {
          const titleField = h("input", { value: editableCv?.title || "", maxlength: 100 });
          const summaryField = h("textarea", { rows: 4 }, editableCv?.content?.summary || "");
          const skillsField = h("textarea", { rows: 4 }, editableCv?.content?.skills || "");
          const expField = h("textarea", { rows: 6 }, editableCv?.content?.experience || "");
          const downloadId = item.approved_cv?.id || item.draft_cv?.id || item.recommended_cv?.id;

          return h("details", { class: "studio-review", open: rec.status === "ready" },
            h("summary", null, t("cvstudio.review.toggle")),
            reasoning.why_best ? h("p", null, reasoning.why_best) : "",
            reasoning.suggested_changes?.length ? h("ul", { class: "small" }, ...reasoning.suggested_changes.map(s => h("li", null, s))) : "",
            reasoning.hard_gaps?.length ? h("p", { class: "small overdue" }, `${t("cvstudio.gaps")}: ${reasoning.hard_gaps.join(" · ")}`) : "",
            reasoning.missing_skills?.length ? h("p", { class: "muted small" }, `${t("cvstudio.missing")}: ${reasoning.missing_skills.slice(0, 8).join(", ")}`) : "",
            reasoning.rankings?.length ? h("div", { class: "studio-rankings small" },
              h("strong", null, t("cvstudio.rankings")),
              h("ul", null, ...reasoning.rankings.slice(0, 4).map(r => h("li", null, `${r.title} — ${r.score}/100`)))) : "",
            editableCv ? h("div", { class: "studio-edit-grid" },
              h("label", { class: "field" }, t("cvstudio.edit.title"), titleField),
              h("label", { class: "field" }, t("cvstudio.edit.summary"), summaryField),
              h("label", { class: "field" }, t("cvstudio.edit.skills"), skillsField),
              h("label", { class: "field" }, t("cvstudio.edit.experience"), expField)) : "",
            h("div", { class: "row" },
              editableCv ? h("button", {
                type: "button",
                class: "small",
                onclick: async e => {
                  e.target.disabled = true;
                  try {
                    await api(`/api/admin/cv-recommendations/${item.job_id}/approve`, {
                      method: "POST",
                      body: {
                        cv_id: editableCv.id,
                        title: titleField.value.trim(),
                        content: {
                          summary: summaryField.value,
                          skills: skillsField.value,
                          experience: expField.value,
                        },
                      },
                    });
                    cardFeedback.replaceChildren(message(t("cvstudio.approved")));
                    await load();
                  } catch (err) {
                    cardFeedback.replaceChildren(message(err.message, true));
                    e.target.disabled = false;
                  }
                },
              }, t("cvstudio.approve")) : "",
              downloadId ? h("a", { class: "btn secondary small", href: `/api/cvs/${downloadId}/formatted.pdf?download=1` }, t("cv.downloadPdf")) : "",
              downloadId ? h("a", { class: "btn secondary small", href: `/api/cvs/${downloadId}/formatted.docx` }, t("cv.downloadDocx")) : ""));
        })() : "";

        return h("article", { class: "studio-job" },
          h("div", { class: "studio-job-head" },
            h("div", { class: "studio-job-info" },
              h("strong", null, item.title),
              h("p", { class: "muted small" }, [item.company, item.location, item.status].filter(Boolean).join(" · ")),
              h("div", { class: "setting-summary" },
                statusTag,
                rec?.action ? actionBadge(rec.action) : "",
                rec?.score ? h("span", { class: "tag" }, `${rec.score}/100`) : "",
                item.approved_cv ? h("span", { class: "tag new" }, `${t("cvstudio.attached")}: ${item.approved_cv.title}`) : "")),
            analyzeBtn),
          cardFeedback,
          reviewPanel);
      }) : [h("p", { class: "muted" }, t("cvstudio.jobs.empty"))];

      const jobsCard = h("section", { class: "card studio-card" },
        h("h2", null, t("cvstudio.jobs.title")),
        ...jobCards);

      // ---- 4. Indexed source CVs & version history
      const cvItems = data.source_cvs.length ? data.source_cvs.map(cv => {
        const revBox = h("div", { class: "studio-revs small" });
        const revDetails = h("details", {
          class: "studio-rev-details",
          ontoggle: async e => {
            if (!e.target.open || revBox.dataset.loaded) return;
            revBox.dataset.loaded = "1";
            revBox.textContent = t("common.loading");
            try {
              const res = await api(`/api/cvs/${cv.id}/revisions`, { fresh: true });
              revBox.replaceChildren(...(res.revisions.length
                ? [h("ul", null, ...res.revisions.map(r => h("li", null, `v${r.version} (${r.origin}) · ${dateTime(r.created_at)}${r.note ? ` — ${r.note}` : ""}`)))]
                : [h("p", { class: "muted" }, t("cvstudio.revs.none"))]));
            } catch (err) { revBox.replaceChildren(message(err.message, true)); }
          },
        }, h("summary", null, t("cvstudio.revs.toggle", { count: cv.revision_count || 0 })), revBox);

        return h("div", { class: "studio-cv-row" },
          h("div", { class: "studio-cv-main" },
            h("strong", null, cv.title),
            h("span", { class: "muted small" }, `${cv.source_path} · ${cv.language.toUpperCase()}`),
            revDetails),
          h("div", { class: "studio-cv-actions" },
            h("a", { class: "btn secondary small", href: `/api/cvs/${cv.id}/formatted.pdf?download=1` }, t("cv.downloadPdf")),
            h("a", { class: "btn secondary small", href: `/api/cvs/${cv.id}/formatted.docx` }, t("cv.downloadDocx"))));
      }) : [h("p", { class: "muted" }, t("cvstudio.cvs.empty"))];

      const cvsCard = h("section", { class: "card studio-card" },
        h("h2", null, t("cvstudio.cvs.title")),
        ...cvItems);

      body.replaceChildren(stats, repoCard, jobsCard, cvsCard);
    }

    await load();
  },
});
