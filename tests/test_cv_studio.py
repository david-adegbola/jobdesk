import base64
import io
import json
import tempfile
import unittest
import zipfile
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from unittest.mock import patch
from urllib import error, request

import auth
import cv_docx
import db
import server
import tasks
from core import cv_intelligence, cv_repo, totp

SAMPLE_TEX = r"""
\documentclass[a4paper,11pt]{article}
\cvrole{Technical Trainee}
\begin{document}
\begin{cvheader}
{\Huge \textsc{Alex Example}}
\cvline[2.4cm]{\cvt{location}:}{Joensuu, Finland}
\cvline[2.4cm]{\cvt{phone}:}{+358 40 000 0000}
\cvline[2.4cm]{\cvt{email}:}{\href{mailto:alex@example.test}{alex@example.test}}
\cvline[2.4cm]{Links:}{\href{https://github.com/alex}{github.com/alex}}
\end{cvheader}
\section{\cvt{summary}}
\begin{tabular}{p{0.9\textwidth}}
Python and Linux student building automation tools and SQLite databases.
\end{tabular}
\section{\cvt{education}}
\cvline{2024--present:}{B.Sc Information Technology, Example University}
\section{\cvt{skills}}
\cvline{Programming:}{Python, SQL, SQLite, Linux, GitHub Actions}
\cvline{\cvt{cards}:}{Occupational safety card}
\cvline{\cvt{languages}:}{English (fluent); Finnish (basic)}
\section{\cvt{experience}}
\begin{cventry}{Jan 2025--present}{\job{Automation Intern}{Example Oy}}
Built Python scripts and SQLite pipelines for weekly reporting.\par
Wrote automated unit tests in GitHub Actions.
\sotagrow{python,sqlite,automation,testing}
\end{cventry}
\section{\cvt{references}}
\cvline{Jane Manager:}{Engineering Lead, Example Oy, +358 40 111 2222}
\end{document}
"""

SAMPLE_WAREHOUSE_TEX = r"""
\documentclass[a4paper,11pt]{article}
\cvrole{Warehouse Worker}
\begin{document}
\begin{cvheader}
{\Huge \textsc{Alex Example}}
\cvline[2.4cm]{\cvt{location}:}{Joensuu, Finland}
\cvline[2.4cm]{\cvt{email}:}{\href{mailto:alex@example.test}{alex@example.test}}
\end{cvheader}
\section{\cvt{summary}}
Reliable warehouse and logistics worker experienced in picking, packing and inventory counts.
\section{\cvt{skills}}
\cvline{Logistics:}{Picking, packing, pallet jack, inventory control, shift work}
\section{\cvt{experience}}
\begin{cventry}{Jun 2024--Dec 2024}{\job{Warehouse Assistant}{Nordic Logistics Oy}}
Handled daily picking, packing, and shipping schedules safely.
\end{cventry}
\section{\cvt{references}}
\cvt{refsavailable}
\end{document}
"""


class CvRepoAndDocxTests(unittest.TestCase):
    def test_parse_tex_cv_extracts_all_sections(self):
        parsed = cv_repo.parse_tex_cv(SAMPLE_TEX, "roles/tech-trainee/cv-en.tex")
        self.assertEqual(parsed["language"], "en")
        self.assertEqual(parsed["title"], "Technical Trainee (EN)")
        c = parsed["content"]
        self.assertEqual(c["full_name"], "Alex Example")
        self.assertEqual(c["email"], "alex@example.test")
        self.assertIn("Python", c["skills"])
        self.assertIn("Occupational safety card", c["certifications"])
        self.assertIn("English (fluent)", c["languages"])
        self.assertIn("Automation Intern — Example Oy", c["experience"])
        self.assertIn("Tags: python,sqlite,automation,testing", c["experience"])
        self.assertIn("Jane Manager: Engineering Lead, Example Oy", c["references"])
        wh = cv_repo.parse_tex_cv(SAMPLE_WAREHOUSE_TEX, "roles/warehouse/cv-en.tex")
        self.assertEqual(wh["content"]["references"], "References available upon request.")
        wh_fi = cv_repo.parse_tex_cv(SAMPLE_WAREHOUSE_TEX, "roles/warehouse/cv-fi.tex")
        self.assertEqual(wh_fi["content"]["references"], "Suosittelijat pyydettäessä.")

    def test_docx_builder_produces_valid_ooxml_archive(self):
        parsed = cv_repo.parse_tex_cv(SAMPLE_TEX, "roles/tech-trainee/cv-en.tex")
        raw = cv_docx.build_cv_docx(parsed)
        with zipfile.ZipFile(io.BytesIO(raw)) as zf:
            names = set(zf.namelist())
            self.assertIn("word/document.xml", names)
            self.assertIn("[Content_Types].xml", names)
            xml = zf.read("word/document.xml").decode("utf-8")
            self.assertIn("Alex Example", xml)
            self.assertIn("Automation Intern", xml)
        self.assertTrue(cv_docx.docx_filename(parsed).endswith(".docx"))


class CvStudioApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.old_db_file = db.DB_FILE
        db.DB_FILE = Path(self.tmp.name) / "test.db"
        db.init()
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
        self.port = self.httpd.server_address[1]
        self.thread = Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()
        self.admin = db.create_admin("admin@example.test", "Admin Example", totp.new_secret())
        self.member_id = db.create_user("Member Example", "member@example.test")

    def tearDown(self):
        self.httpd.shutdown()
        self.httpd.server_close()
        db.DB_FILE = self.old_db_file
        self.tmp.cleanup()

    def _cookie_for(self, user_id):
        token, _ = auth.new_session(user_id)
        return f"jobdesk_session={token}"

    def _req(self, path, cookie, body=None):
        data = json.dumps(body).encode("utf-8") if body is not None else None
        headers = {"Cookie": cookie}
        if data is not None:
            headers["Content-Type"] = "application/json"
            headers["Origin"] = f"http://127.0.0.1:{self.port}"
        req = request.Request(f"http://127.0.0.1:{self.port}{path}", data=data, headers=headers)
        try:
            with request.urlopen(req) as resp:
                raw = resp.read()
                ctype = resp.headers.get("Content-Type", "")
                return resp.status, (json.loads(raw.decode("utf-8")) if "json" in ctype else raw)
        except error.HTTPError as err:
            return err.code, json.loads(err.read().decode("utf-8"))

    def _mock_fetcher(self, url, token=""):
        if "/git/trees/" in url:
            return {
                "sha": "abc1234567890",
                "tree": [
                    {"type": "blob", "path": "roles/tech-trainee/cv-en.tex"},
                    {"type": "blob", "path": "roles/warehouse/cv-en.tex"},
                    {"type": "blob", "path": "facts.json"},
                ],
            }
        if "tech-trainee/cv-en.tex" in url:
            return {"encoding": "base64", "content": base64.b64encode(SAMPLE_TEX.encode()).decode()}
        if "warehouse/cv-en.tex" in url:
            return {"encoding": "base64", "content": base64.b64encode(SAMPLE_WAREHOUSE_TEX.encode()).decode()}
        if "facts.json" in url:
            return {"encoding": "base64", "content": base64.b64encode(json.dumps({"name": "Alex Example"}).encode()).decode()}
        raise AssertionError(f"Unexpected URL: {url}")

    def test_non_admin_cannot_access_cv_studio(self):
        cookie = self._cookie_for(self.member_id)
        status, err = self._req("/api/admin/cv-studio", cookie)
        self.assertEqual(status, 403)
        self.assertEqual(err["code"], "admin.required")

    def test_full_admin_cv_repo_sync_auto_match_approve_and_docx_flow(self):
        cookie = self._cookie_for(self.admin["id"])

        # 1. Connect repository with write-only token (never echoed back)
        status, res = self._req("/api/admin/cv-repo", cookie, {
            "repo": "david-adegbola/cv", "branch": "main", "token": "github_pat_secret_123",
        })
        self.assertEqual(status, 200)
        self.assertEqual(res["repo"]["repo"], "david-adegbola/cv")
        self.assertTrue(res["repo"]["has_token"])
        self.assertNotIn("token", res["repo"])

        # 2. Sync repository via mocked GitHub API
        with patch("core.cv_repo._default_fetch_json", side_effect=self._mock_fetcher):
            status, synced = self._req("/api/admin/cv-repo/sync", cookie, {})
        self.assertEqual(status, 200)
        self.assertEqual(synced["indexed"], 2)
        self.assertEqual(synced["updated"], 2)

        # Re-syncing unchanged content creates 0 new revisions
        with patch("core.cv_repo._default_fetch_json", side_effect=self._mock_fetcher):
            status, synced2 = self._req("/api/admin/cv-repo/sync", cookie, {})
        self.assertEqual(status, 200)
        self.assertEqual(synced2["updated"], 0)

        # 3. Save a Python/SQLite job -> automatically triggers CV match task
        status, added = self._req("/api/jobs", cookie, {
            "title": "Python Automation Developer",
            "company": "Nordic Data Oy",
            "location": "Helsinki",
            "ad_text": "We need a Python developer with SQLite, Linux, SQL and GitHub Actions automation testing experience.",
        })
        self.assertEqual(status, 200)
        job_id = added["id"]
        tasks.run_pending()
        # Background worker thread may already have claimed the task; wait briefly for it to finish
        import time
        for _ in range(40):
            _, studio = self._req("/api/admin/cv-studio", cookie)
            entry = next(j for j in studio["jobs"] if j["job_id"] == job_id)
            if entry["recommendation"] and entry["recommendation"]["status"] in ("ready", "failed"):
                break
            time.sleep(0.05)

        # 4. Inspect studio dashboard: Technical Trainee CV must beat Warehouse CV
        status, studio = self._req("/api/admin/cv-studio", cookie)
        self.assertEqual(status, 200)
        self.assertEqual(studio["counts"]["indexed_cvs"], 2)
        job_entry = next(j for j in studio["jobs"] if j["job_id"] == job_id)
        rec = job_entry["recommendation"]
        self.assertEqual(rec["status"], "ready")
        self.assertIn(rec["action"], ("use_existing", "tailor_existing", "create_new"))
        self.assertEqual(job_entry["recommended_cv"]["title"], "Technical Trainee (EN)")

        # 5. Approve with inline edits -> never overwrites original synced source CV!
        source_cv = next(c for c in studio["source_cvs"] if c["title"] == "Technical Trainee (EN)")
        orig_summary = source_cv["content"]["summary"]
        status, approved = self._req(f"/api/admin/cv-recommendations/{job_id}/approve", cookie, {
            "title": "Nordic Data — Approved CV",
            "content": {"summary": "Approved tailored summary for Nordic Data Oy."},
        })
        self.assertEqual(status, 200)
        self.assertTrue(approved["ok"])
        self.assertNotEqual(approved["approved_cv_id"], source_cv["id"])

        # Original synced source CV remains untouched
        refreshed_source = db.get_cv(source_cv["id"], self.admin["id"])
        self.assertEqual(refreshed_source["content"]["summary"], orig_summary)

        # 6. Revisions endpoint & DOCX export work on the approved CV
        status, revs = self._req(f"/api/cvs/{approved['approved_cv_id']}/revisions", cookie)
        self.assertEqual(status, 200)
        self.assertGreaterEqual(len(revs["revisions"]), 1)

        status, docx_bytes = self._req(f"/api/cvs/{approved['approved_cv_id']}/formatted.docx", cookie)
        self.assertEqual(status, 200)
        self.assertTrue(docx_bytes.startswith(b"PK"))


if __name__ == "__main__":
    unittest.main()
