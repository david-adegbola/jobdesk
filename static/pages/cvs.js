// My CV: the member's CVs on the left (main, other languages, tailored copies), the chosen CV in a section
// editor in the middle, and a live preview of the page on the right. The PDF itself comes from the LaTeX template.
// Two languages meet here: the interface's (labels, help) and the CV's own (the preview's section headings).
import { api, h, register, message } from "../core.js";
import { fullDate, has, parseDay, relativeDays, shortDate, t } from "../i18n.js";

// [key, English heading, Finnish heading, input type]: the headings are the CV's own, in the CV's language
const fields = [
  ["full_name", "Name", "Nimi", "text"],
  ["email", "Email", "Sähköposti", "email"],
  ["phone", "Phone", "Puhelin", "tel"],
  ["location", "Location", "Sijainti", "text"],
  ["target_role", "Target role", "Tavoiteltu tehtävä", "text"],
  ["summary", "Profile", "Profiili", "textarea"],
  ["education", "Education", "Koulutus", "textarea"],
  ["experience", "Experience", "Työkokemus", "textarea"],
  ["skills", "Skills", "Osaaminen", "textarea"],
  ["projects", "Projects and research", "Projektit ja tutkimus", "textarea"],
  ["hobbies", "Hobbies", "Harrastukset", "textarea"],
  ["references", "References", "Suosittelijat", "textarea"],
  ["certifications", "Certifications", "Sertifikaatit", "textarea"],
  ["languages", "Languages", "Kielitaito", "textarea"],
  ["links", "Links", "Linkit", "textarea"],
];
const ABOUT = ["full_name", "target_role", "email", "phone", "location"];
const SECTIONS = ["summary", "experience", "education", "skills", "projects", "languages", "certifications", "hobbies", "references", "links"];
const langName = code => (has(`lang.${code}`) ? t(`lang.${code}`) : code);

// Set by the What to study page: an unsaved draft for one type of role
const DRAFT_KEY = "jobdesk:cv-draft";

function takeDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    sessionStorage.removeItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) { return null; }
}

// "today", "yesterday", "3 days ago" / "tänään", "eilen", "3 päivää sitten"; older: the date
function updated(value) {
  const d = parseDay(value);
  if (!d) return t("cv.recently");
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Math.round((today - d) / 86400000);
  return days < 7 ? relativeDays(-Math.max(0, days)) : d.getFullYear() !== today.getFullYear() ? fullDate(d) : shortDate(d);
}

function grow(el) {
  const fit = () => { el.style.height = "auto"; el.style.height = `${el.scrollHeight + 3}px`; };
  el.addEventListener("input", fit);
  requestAnimationFrame(fit);
  return el;
}

register({
  id: "cvs",
  async render(main) {
    const heading = h("h1", { tabindex: "-1", "data-focus": "cv-heading" }, t("cv.title.1"), h("span", { class: "serif" }, t("cv.title.2")));
    const headActions = h("div", { class: "page-head-side" });
    main.append(h("div", { class: "page-head" },
      h("div", null, heading, h("p", { class: "muted" }, t("cv.lede"))),
      headActions));
    let cvs = [];
    let example = null;
    let editor = null;
    let roles = { master: null, tailored: new Set() };
    const status = h("div", { role: "status" });
    const layout = h("div", { class: "cv-layout" });
    main.append(status, layout);

    async function refresh(selectId) {
      try {
        const [cvList, exampleResult, prep] = await Promise.all([
          api("/api/cvs"), api("/api/cvs/example"), api("/api/prepare").catch(() => null)]);
        cvs = cvList.cvs;
        example = exampleResult.cv;
        const untailored = new Set((prep?.cvs || cvs).map(c => c.id));
        roles = { master: prep?.master_cv_id ?? null, tailored: new Set(cvs.filter(c => !untailored.has(c.id)).map(c => c.id)) };
        editor = null;
        const draft = takeDraft();
        if (draft) {
          editor = createEditorState(draft, "create");
          editor.fromPlan = draft.based_on || true;
        } else {
          const pick = cvs.find(c => c.id === selectId) || cvs.find(c => c.id === roles.master) || cvs[0];
          if (pick) editor = createEditorState(pick, "edit");
        }
        draw();
      } catch (err) {
        status.replaceChildren(message(err.message, true));
      }
    }

    // Leaving an editor with unsaved changes asks first
    let isDirty = () => false;
    function leave(next) {
      if (isDirty() && !window.confirm(t("cv.discard"))) return;
      next();
    }
    const startNew = () => leave(() => { editor = createEditorState(example, "create"); editor.fromExample = true; draw(); });

    function readFileAsBase64(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const raw = String(reader.result || "");
          resolve(raw.includes(",") ? raw.split(",", 2)[1] : raw);
        };
        reader.onerror = () => reject(new Error(t("errors.cv.import_corrupt")));
        reader.readAsDataURL(file);
      });
    }

    async function handleUpload(file) {
      if (!file) return;
      const name = file.name || "";
      if (!/\.(pdf|docx)$/i.test(name)) {
        status.replaceChildren(message(t("errors.cv.import_type"), true));
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        status.replaceChildren(message(t("errors.cv.import_size"), true));
        return;
      }
      leave(async () => {
        status.replaceChildren(message(t("cv.upload.parsing")));
        try {
          const data_base64 = await readFileAsBase64(file);
          const parsed = await api("/api/cvs/parse", { method: "POST", body: { filename: name, data_base64 } });
          editor = createEditorState(parsed.cv, "create");
          editor.fromImport = {
            filename: parsed.filename || name,
            count: (parsed.extracted_fields || []).length,
            versions: Array.isArray(parsed.versions) && parsed.versions.length > 1 ? parsed.versions : null,
          };
          status.replaceChildren();
          draw();
          layout.querySelector(".cv-editor h2")?.focus();
        } catch (err) {
          status.replaceChildren(message(err.message, true));
        }
      });
    }

    function makeDropzone(compact = false) {
      const fileInput = h("input", {
        type: "file",
        class: "visually-hidden",
        accept: ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        onchange: () => {
          const [file] = fileInput.files || [];
          fileInput.value = "";
          if (file) handleUpload(file);
        },
      });
      const zone = h("div", {
        class: "cv-dropzone" + (compact ? " is-compact" : ""),
        ondragenter: e => { e.preventDefault(); zone.classList.add("is-dragover"); },
        ondragover: e => { e.preventDefault(); zone.classList.add("is-dragover"); },
        ondragleave: e => { if (!zone.contains(e.relatedTarget)) zone.classList.remove("is-dragover"); },
        ondrop: e => {
          e.preventDefault();
          zone.classList.remove("is-dragover");
          const file = e.dataTransfer?.files?.[0];
          if (file) handleUpload(file);
        },
      },
        fileInput,
        h("p", { class: "cv-dropzone-title" }, compact ? t("cv.upload.compactTitle") : t("cv.upload.title")),
        h("p", { class: "muted small" }, t("cv.upload.hint")),
        h("button", { type: "button", class: compact ? "secondary small" : "secondary", onclick: () => fileInput.click() }, t("cv.upload.choose")));
      return zone;
    }

    function versionsList() {
      const order = [...cvs].sort((a, b) => roles.tailored.has(a.id) - roles.tailored.has(b.id));
      return h("nav", { class: "cv-versions", "aria-label": t("cv.yours") },
        h("p", { class: "overline" }, t("cv.yours")),
        order.map(cv => h("button", { type: "button", class: "cv-version", "aria-current": editor?.id === cv.id ? "true" : null,
          "data-focus": `cv-edit:${cv.id}`, onclick: () => leave(() => { editor = createEditorState(cv, "edit"); draw(); }) },
          h("span", { class: "cv-version-title" }, h("strong", null, cv.title),
            roles.tailored.has(cv.id) ? h("span", { class: "tag ai" }, t("cv.tailored")) : ""),
          h("span", { class: "muted small" }, t("cv.versionMeta", { language: langName(cv.language), when: updated(cv.updated_at) })))),
        h("button", { type: "button", class: "secondary", "data-focus": "cv-create", onclick: startNew }, t("cv.new")),
        makeDropzone(true),
        h("p", { class: "muted small" }, t("cv.exampleNote"), " ",
          h("a", { href: "/api/cvs/example.pdf", target: "_blank", rel: "noopener" }, t("cv.examplePdf")), "."));
    }

    function draw() {
      headActions.replaceChildren();
      if (!editor) {
        isDirty = () => false;
        layout.replaceChildren(h("div", { class: "empty-state cv-empty" },
          h("p", { class: "empty-title" }, t("cv.empty")),
          h("p", null, t("cv.empty.text")),
          makeDropzone(false),
          h("div", { class: "row", style: "justify-content: center" },
            h("button", { type: "button", "data-focus": "cv-create", onclick: startNew }, t("cv.empty.fill")),
            h("a", { class: "btn secondary", href: "/api/cvs/example.pdf", target: "_blank", rel: "noopener" }, t("cv.empty.example")))));
        return;
      }
      renderEditor();
    }

    function renderEditor() {
      const current = editor;
      const values = current.content || (current.content = {});
      const controls = {};
      const textChanged = () => controls.title.value.trim() !== current.original.title
        || fields.some(([key]) => controls[key].value.trim() !== (current.original.content[key] || ""));
      isDirty = () => Boolean(current.fromImport) || textChanged() || controls.language.value !== current.original.language;
      const languageNote = h("p", { class: "muted small", role: "status" }, current.languageNote || "");
      // Choosing a language opens this CV's version in that language when there is one
      // (a draft from What to study is rebuilt in that language); otherwise the text stays as written.
      async function switchLanguage(code) {
        const language = langName(code);
        const other = (current.versions || {})[code];
        const target = other && other !== current.id ? cvs.find(cv => cv.id === other) : null;
        const replaces = current.role_id || target;
        if (replaces && textChanged() && !window.confirm(t("cv.lang.openOther", { language }))) {
          controls.language.value = current.language;
          return;
        }
        if (current.role_id) {
          try {
            const { cv } = await api(`/api/skills/draft/${encodeURIComponent(current.role_id)}/${code}`);
            editor = createEditorState(cv, "create");
            editor.fromPlan = cv.based_on || true;
            editor.languageNote = cv.based_on ? t("cv.lang.draftBased", { language, title: cv.based_on }) : t("cv.lang.draft", { language });
          } catch (err) {
            controls.language.value = current.language;
            status.replaceChildren(message(err.message, true));
            return;
          }
        } else if (target && current.mode === "edit") {
          editor = createEditorState(target, "edit");
          editor.languageNote = t("cv.lang.editing", { language, title: target.title });
        } else if (target) {
          editor = createEditorState({ ...target, id: undefined, title: `${target.title} ${t("cv.copySuffix")}` }, "copy");
          editor.languageNote = t("cv.lang.copying", { language, title: target.title });
        } else {
          current.language = code;
          languageNote.textContent = t(current.mode === "edit" ? "cv.lang.noVersionEdit" : "cv.lang.noVersion", { language });
          return;
        }
        draw();
        layout.querySelector(".cv-editor select")?.focus();
      }

      for (const [key, , , type] of fields) {
        controls[key] = type === "textarea"
          ? grow(h("textarea", { name: key, rows: key === "summary" ? 3 : 4, maxlength: 12000, value: values[key] || "" }))
          : h("input", { name: key, type, maxlength: 500, value: values[key] || "" });
      }
      controls.title = h("input", { value: current.title || "", required: true, maxlength: 120 });
      // The CV's own language: each option named in its own language
      controls.language = h("select", { onchange: () => switchLanguage(controls.language.value) },
        h("option", { value: "en", lang: "en", selected: current.language === "en" }, "English"),
        h("option", { value: "fi", lang: "fi", selected: current.language === "fi" }, "Suomi"));
      const label = key => t(`cv.field.${key}`);

      // Live preview of the page, with headings in the CV's language
      const preview = h("div", { class: "cv-page", "aria-hidden": "true", lang: current.language });
      function drawPreview() {
        const v = key => controls[key].value.trim();
        const cvHeading = key => fields.find(f => f[0] === key)[controls.language.value === "fi" ? 2 : 1];
        preview.lang = controls.language.value;
        preview.replaceChildren(
          h("div", { class: "cvp-head" }, h("strong", null, v("full_name") || t("cv.preview.name")), h("span", null, v("target_role"))),
          h("p", { class: "cvp-contact" }, [v("location"), v("phone"), v("email")].filter(Boolean).join(" · ")),
          ...SECTIONS.filter(key => v(key)).map(key => h("div", { class: "cvp-section" },
            h("p", { class: "cvp-title" }, cvHeading(key).toUpperCase()),
            h("p", { class: "cvp-text" }, v(key)))));
      }
      for (const el of Object.values(controls)) el.addEventListener("input", drawPreview);
      drawPreview();

      const form = h("form", { class: "cv-editor", onsubmit: async event => {
        event.preventDefault();
        current.title = controls.title.value.trim();
        current.language = controls.language.value;
        current.content = Object.fromEntries(fields.map(([key]) => [key, controls[key].value.trim()]));
        let saved;
        try {
          saved = await api(current.mode === "edit" ? `/api/cvs/${current.id}` : "/api/cvs", {
            method: "POST",
            body: { title: current.title, language: current.language, content: current.content },
          });
        } catch (err) {
          status.replaceChildren(message(err.message, true));
          return;
        }
        isDirty = () => false;
        status.replaceChildren(message(t("cv.saved")));
        await refresh(saved.id);
        layout.querySelector(`[data-focus="cv-edit:${saved.id}"]`)?.focus();
      } },
        h("div", { class: "cv-editor-head" },
          h("h2", { tabindex: "-1" }, current.mode === "edit" ? current.title
            : current.mode === "copy" ? t("cv.copyOf", { title: current.title.replace(` ${t("cv.copySuffix")}`, "") }) : t("cv.newTitle"))),
        current.mode === "copy" ? h("p", { class: "muted" }, t("cv.copyNote")) : "",
        current.fromImport ? h("div", { class: "cv-note" },
          h("p", { style: "margin: 0" }, t("cv.upload.review", { file: current.fromImport.filename, count: current.fromImport.count })),
          current.fromImport.versions ? h("div", { class: "row", style: "margin-top: 8px; align-items: center" },
            h("span", { class: "muted small" }, t("cv.upload.bilingual")),
            ...current.fromImport.versions.map(v => h("button", {
              type: "button",
              class: v.cv.language === current.language ? "small" : "secondary small",
              onclick: () => {
                const versions = current.fromImport.versions;
                const filename = current.fromImport.filename;
                editor = createEditorState(v.cv, "create");
                editor.fromImport = { filename, count: (v.extracted_fields || []).length, versions };
                draw();
              },
            }, langName(v.cv.language)))) : "") : "",
        current.fromExample ? h("p", { class: "cv-note" }, t("cv.exampleDraft")) : "",
        current.fromPlan ? h("p", { class: "cv-note" }, (typeof current.fromPlan === "string"
          ? t("cv.plan.based", { title: current.fromPlan }) : t("cv.plan.started")), " ", t("cv.plan.help")) : "",
        h("div", { class: "cv-grid" },
          h("label", { class: "field" }, t("cv.cvTitle"), controls.title),
          h("label", { class: "field" }, t("cv.language"), controls.language, languageNote)),
        h("section", { class: "cv-section" }, h("div", { class: "cv-section-head" }, h("h3", null, t("cv.about"))),
          h("div", { class: "cv-grid" }, ABOUT.map(key => h("label", { class: "field" }, label(key), controls[key])))),
        SECTIONS.map(key => h("section", { class: "cv-section" },
          h("div", { class: "cv-section-head" }, h("h3", null, label(key)),
            has(`cv.guide.${key}`) ? h("span", { class: "muted small" }, t(`cv.guide.${key}`)) : ""),
          h("label", { class: "field" }, h("span", { class: "visually-hidden" }, label(key)), controls[key]))),
        h("div", { class: "row cv-actions" },
          h("button", { type: "submit" }, current.mode === "edit" ? t("cv.saveChanges") : t("cv.create"))));

      if (current.mode === "edit") headActions.append(
        h("a", { class: "btn secondary", href: `/api/cvs/${current.id}/formatted.pdf`, target: "_blank", rel: "noopener",
          title: t("cv.previewPdf.help") }, t("cv.previewPdf")),
        h("a", { class: "btn secondary", href: `/api/cvs/${current.id}/formatted.pdf?download=1`,
          title: t("cv.downloadPdf.help") }, t("cv.downloadPdf")),
        h("a", { class: "btn secondary", href: `/api/cvs/${current.id}/formatted.docx` }, t("cv.downloadDocx")),
        h("button", { type: "button", class: "secondary", "data-focus": `cv-copy:${current.id}`, onclick: () => leave(() => {
          editor = createEditorState({ ...current, id: undefined, title: `${current.title} ${t("cv.copySuffix")}` }, "copy"); draw();
        }) }, t("cv.makeCopy")),
        h("button", { type: "button", class: "danger secondary", "data-focus": `cv-delete:${current.id}`, onclick: async () => {
          if (!window.confirm(t("cv.deleteConfirm", { title: current.title }))) return;
          try {
            await api(`/api/cvs/${current.id}/delete`, { method: "POST" });
            isDirty = () => false;
            await refresh();
            heading.focus();
          } catch (err) { status.replaceChildren(message(err.message, true)); }
        } }, t("common.delete")));

      layout.replaceChildren(versionsList(), form,
        h("aside", { class: "cv-preview" }, h("p", { class: "overline" }, t("cv.preview")), preview,
          h("p", { class: "muted small" }, current.mode === "edit" ? t("cv.preview.edit") : t("cv.preview.new"))));
    }

    function createEditorState(cv, mode) {
      const content = Object.fromEntries(fields.map(([key]) => [key, cv.content?.[key] || ""]));
      const editorState = { ...cv, content, mode };
      editorState.original = {
        title: cv.title || "",
        language: cv.language || "en",
        content: { ...content },
      };
      return editorState;
    }

    await refresh();
  },
});
