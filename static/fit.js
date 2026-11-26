// How well a job fits the member's CV: the rating, strengths, gaps and recommendations, from
// POST /api/jobs/<id>/evaluate (queued in the background) and GET /api/jobs/<id>/fit.
// The comparison's own sentences (summary, strengths, gaps, advice) come from the server as written.
import { api, errorText, h, message } from "./core.js";
import { dateTime, t } from "./i18n.js";

// The words carry the meaning; the colour only repeats it.
const FIT_CLASS = { strong: "tag new", possible: "tag", stretch: "tag warn", weak: "tag bad" };
export const fitLabel = rating => t(`fit.${FIT_CLASS[rating] ? rating : "stretch"}`);

// The fit ring, shared by Home, My jobs and the Tracker. A current CV comparison is a rating, shown as a symbol
// that fits the ring (the colour repeats it, the label says it in words); otherwise the keyword match, 0–100.
const RATING = {
  strong: { score: 90, symbol: "✓✓", level: "high" },
  possible: { score: 70, symbol: "✓", level: "mid" },
  stretch: { score: 50, symbol: "≈", level: "low" },
  weak: { score: 30, symbol: "✗", level: "low" },
};

export function fitScore(job) {
  if (job?.fit && !job.fit.stale) return (RATING[job.fit.suitability] || RATING.stretch).score;
  return job?.match?.score || 0;
}

export function fitRing(job, size = "") {
  if (!job) return "";
  if (job.fit && !job.fit.stale) {
    const rating = RATING[job.fit.suitability] || RATING.stretch;
    return h("span", { class: `fit-ring ${size} ${rating.level} is-rating`, role: "img",
      "aria-label": t("fit.ringRating", { rating: fitLabel(job.fit.suitability) }) },
      h("span", { "aria-hidden": "true" }, rating.symbol));
  }
  const n = job.match?.score || 0;
  const level = n >= 75 ? "high" : n >= 60 ? "mid" : "low";
  return h("span", { class: `fit-ring ${size} ${level}`, role: "img", "aria-label": t("fit.ringMatch", { score: n }) },
    h("span", { "aria-hidden": "true" }, String(n)));
}

export function fitBadge(f) {
  return h("span", { class: FIT_CLASS[f.suitability] || FIT_CLASS.stretch },
    fitLabel(f.suitability) + (f.stale ? ` ${t("fit.outOfDate")}` : ""));
}

function evaluationView(e, jobId, onChange) {
  const quote = q => q ? h("div", { class: "small" }, t("fit.ad"), " ", h("q", null, q)) : "";
  const list = (items, render, empty) => items.length ? h("ul", null, items.map(i => h("li", null, render(i))))
    : h("p", { class: "muted small" }, empty);
  const method = ["llm", "rules"].includes(e.method) ? t(`fit.method.${e.method}`) : e.method;
  return h("div", { class: "fit" },
    h("p", null, fitBadge(e), " ", e.summary || ""),
    e.notice ? h("p", { class: "muted small" }, e.notice) : "",
    h("h3", null, t("fit.strengths")),
    list(e.strengths, s => [s.point, quote(s.ad_quote),
      h("div", { class: "muted small" }, t("fit.yourCv"), " ", (s.facts || s.fact_ids).join(" · "))], t("fit.noStrengths")),
    h("h3", null, t("fit.gaps")),
    list(e.gaps, g => [h("b", null, g.requirement), quote(g.ad_quote !== g.requirement ? g.ad_quote : ""),
      g.advice ? h("div", { class: "small" }, g.advice) : ""], t("fit.noGaps")),
    h("h3", null, t("fit.recommendations")),
    list(e.recommendations, r => r, t("fit.none")),
    h("p", { class: "muted small" },
      t("fit.compared", { cv: e.cv_title, when: dateTime(e.created_at), method: method + (e.model ? ` (${e.model})` : "") }), " ",
      e.checks?.dropped_strengths || e.checks?.cleared_quotes
        ? t("fit.removed", { strengths: e.checks.dropped_strengths || 0, quotes: e.checks.cleared_quotes || 0 }) + " " : "",
      t("fit.canBeWrong")),
    h("div", { class: "row" },
      h("a", { class: "btn small", href: `#/prepare?job=${jobId}` }, t("fit.prepare")),
      e.stale ? h("button", { class: "secondary small", onclick: () => evaluate(jobId, false).then(onChange) }, t("fit.compareAgain")) : "",
      h("button", { class: "secondary small", onclick: async () => {
        await api(`/api/jobs/${jobId}/status`, { method: "POST", body: { status: "Not a fit" } }); onChange(true);
      } }, t("fit.markNotFit"))));
}

export async function evaluate(jobId, shortlist) {
  return api(`/api/jobs/${jobId}/evaluate`, { method: "POST", body: { shortlist } });
}

// A panel that shows the evaluation, or its progress while the background task runs.
// onChange(reloadList) is called when the member acts on it.
// note: a message to show first (for example "Add a CV first").
export function fitPanel(jobId, onChange, note) {
  const box = h("div", { "aria-live": "polite" }, h("p", { class: "muted small" }, t("common.loading")));
  async function refresh() {
    if (!box.isConnected && box.dataset.started) return;      // the table was redrawn: stop polling
    box.dataset.started = "1";
    try {
      const { evaluation, task } = await api(`/api/jobs/${jobId}/fit`);
      if (task && (task.status === "queued" || task.status === "running")) {
        box.replaceChildren(h("p", { class: "muted small" }, task.status === "queued" ? t("fit.queued") : t("fit.running")));
        setTimeout(refresh, 1500);
        return;
      }
      const failed = task && task.status === "failed" ? message(t("fit.failed", { error: task.error }), true) : "";
      box.replaceChildren(note ? message(note, true) : "", failed, evaluation ? evaluationView(evaluation, jobId, again => again ? onChange(true) : refresh())
        : h("div", { class: "row" }, h("span", { class: "muted small" }, t("fit.notYet")),
          h("button", { class: "secondary small", onclick: async () => { await start(); } }, t("fit.compare"))));
    } catch (error) { box.replaceChildren(message(error.message, true)); }
  }
  async function start(shortlist = false) {
    try {
      const r = await evaluate(jobId, shortlist);
      if (r.needs_cv || r.needs_text) { box.replaceChildren(message(errorText(r), true)); return r; }
      refresh();
      return r;
    } catch (error) { box.replaceChildren(message(error.message, true)); return null; }
  }
  box.start = start;
  setTimeout(refresh, 0);
  return box;
}
