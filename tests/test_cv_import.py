import base64
import unittest
import zlib

import cv_docx
import db
import test_server
from core import cv_import


def _minimal_pdf(lines):
    """Build a minimal valid single-page PDF with a FlateDecode text stream (no external tools)."""
    ops = ["BT", "/F1 11 Tf", "50 750 Td"]
    for i, line in enumerate(lines):
        escaped = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        if i > 0:
            ops.append("0 -14 Td")
        ops.append(f"({escaped}) Tj")
    ops.append("ET")
    compressed = zlib.compress("\n".join(ops).encode("latin-1"))
    return (
        b"%PDF-1.4\n"
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n"
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n"
        b"3 0 obj << /Type /Page /Parent 2 0 R /Contents 4 0 R >> endobj\n"
        b"4 0 obj << /Filter /FlateDecode /Length " + str(len(compressed)).encode() + b" >>\n"
        b"stream\n" + compressed + b"\nendstream\nendobj\n"
        b"%%EOF\n"
    )


class CvImportParserTests(unittest.TestCase):
    def test_docx_roundtrip_extracts_personal_info_and_sections(self):
        sample = {
            "title": "Data Analyst",
            "language": "en",
            "content": {
                "full_name": "Aino Makela",
                "target_role": "Junior Data Analyst",
                "location": "Helsinki, Finland",
                "phone": "+358 40 123 4567",
                "email": "aino.makela@example.test",
                "links": "GitHub: https://github.com/aino-makela",
                "summary": "Business IT student focused on SQL, Python and clear reporting.",
                "education": "2023-2026: BBA Business IT, Example UAS",
                "skills": "Data: Python, SQL, Power BI\nTools: Git, Linux",
                "certifications": "Occupational Safety Card (Työturvallisuuskortti)",
                "languages": "English (fluent); Finnish (intermediate)",
                "experience": "May 2025 - Aug 2025 — Data Intern — Nordic Analytics Oy\nBuilt weekly SQL dashboards.",
                "projects": "2025 — Transit Delay Tracker\nVisualised open bus telemetry in Python.",
                "hobbies": "Orienteering and cycling.",
                "references": "References available upon request.",
            },
        }
        docx_bytes = cv_docx.build_cv_docx(sample)
        result = cv_import.parse_cv_file("Aino_Makela_CV.docx", docx_bytes)
        self.assertEqual(result["cv"]["language"], "en")
        c = result["cv"]["content"]
        self.assertEqual(c["full_name"], "Aino Makela")
        self.assertEqual(c["target_role"], "Junior Data Analyst")
        self.assertEqual(c["email"], "aino.makela@example.test")
        self.assertIn("+358 40 123 4567", c["phone"])
        self.assertIn("Helsinki", c["location"])
        self.assertIn("github.com/aino-makela", c["links"])
        self.assertIn("Business IT student", c["summary"])
        self.assertIn("BBA Business IT", c["education"])
        self.assertIn("Python", c["skills"])
        self.assertIn("Occupational Safety Card", c["certifications"])
        self.assertIn("Finnish", c["languages"])
        self.assertIn("Nordic Analytics Oy", c["experience"])
        self.assertIn("Transit Delay Tracker", c["projects"])
        self.assertIn("Orienteering", c["hobbies"])
        self.assertIn("References available upon request", c["references"])

    def test_pdf_fallback_and_finnish_section_detection(self):
        pdf = _minimal_pdf([
            "Mikko Virtanen",
            "Varastotyöntekijä",
            "Tampere, Finland | +358 50 987 6543 | mikko@example.fi",
            "Profiili",
            "Huolellinen ja oma-aloitteinen varastotyöntekijä.",
            "Työkokemus",
            "2024-2025 - Varastotyöntekijä - Logistiikka Oy",
            "Keräily, pakkaus ja trukkiajo.",
            "Koulutus",
            "2022-2025: Logistiikan perustutkinto, Tampereen ammattiopisto",
            "Osaaminen",
            "Trukkiajo, keräily, SAP-varastojärjestelmä",
            "Sertifikaatit",
            "Työturvallisuuskortti, trukkikortti",
            "Kielitaito",
            "Suomi (äidinkieli), Englanti (hyvä)",
        ])
        result = cv_import.parse_cv_file("Mikko_CV.pdf", pdf)
        c = result["cv"]["content"]
        self.assertEqual(result["cv"]["language"], "fi")
        self.assertEqual(c["full_name"], "Mikko Virtanen")
        self.assertEqual(c["email"], "mikko@example.fi")
        self.assertIn("Tampere", c["location"])
        self.assertIn("Huolellinen", c["summary"])
        self.assertIn("Logistiikan perustutkinto", c["education"])
        self.assertIn("SAP", c["skills"])
        self.assertIn("trukkikortti", c["certifications"])
        self.assertIn("Suomi", c["languages"])

    def test_validation_rejects_bad_types_corrupt_and_empty_files(self):
        with self.assertRaisesRegex(cv_import.CvImportError, "Only PDF and DOCX"):
            cv_import.parse_cv_file("resume.txt", b"hello world")
        with self.assertRaisesRegex(cv_import.CvImportError, "valid PDF or DOCX"):
            cv_import.parse_cv_file("broken.docx", b"not a zip")
        with self.assertRaisesRegex(cv_import.CvImportError, "valid PDF or DOCX"):
            cv_import.parse_cv_file("broken.pdf", b"not a pdf")
        with self.assertRaisesRegex(cv_import.CvImportError, "No readable text"):
            cv_import.parse_cv_file("scanned.pdf", b"%PDF-1.4\n%%EOF\n")

    def test_pdf_fallback_skips_binary_font_streams_and_preserves_tj_spaces(self):
        content_stream = zlib.compress(
            b"BT /F1 11 Tf 50 750 Td "
            b"[(Aino) -250 (Makela)] TJ 0 -14 Td "
            b"(References) Tj 0 -14 Td "
            b"[(Available) -250 (on) -250 (request.)] TJ ET"
        )
        fake_font = zlib.compress(b"\x80\x81\x82BT (5!\xbb\xfdy\xddg\xa9\xd0\xba'P) Tj ET\x90\x91")
        pdf = (
            b"%PDF-1.4\n"
            b"1 0 obj << /Filter /FlateDecode /Length " + str(len(content_stream)).encode() + b" >>\n"
            b"stream\n" + content_stream + b"\nendstream\nendobj\n"
            b"2 0 obj << /Subtype /Type1C /FontFile3 2 0 R /Filter /FlateDecode /Length "
            + str(len(fake_font)).encode() + b" >>\n"
            b"stream\n" + fake_font + b"\nendstream\nendobj\n"
            b"%%EOF\n"
        )
        text, _ = cv_import._extract_pdf_fallback(pdf)
        self.assertIn("Available on request.", text)
        self.assertNotIn("Availableonrequest", text)
        self.assertNotIn("\xbb", text)

    def test_bilingual_cv_splits_finnish_and_english_versions_cleanly(self):
        bilingual_text = "\n".join([
            "David Example",
            "Pesulatyöntekijä",
            "Vaasa, Finland | +358 40 000 0000 | david@example.test",
            "Profiili",
            "Hei! Olen David, ahkera tekijä.",
            "Koulutus",
            "2026-nykyhetki: B.Sc, kestävä metsäbiotalous, UEF",
            "Taidot",
            "Fyysinen työ: Raskas fyysinen työ",
            "Suosittelijat",
            "Suosittelijat pyydettäessä.",
            "",
            "David Example",
            "Laundry Worker",
            "Summary",
            "Hi! I am David, a reliable worker.",
            "Education",
            "2026-present: B.Sc Sustainable Forest Bioeconomy, UEF",
            "Skills",
            "Physical work: Heavy physical work",
            "References",
            "Available on request.",
        ])
        parsed = cv_import.parse_cv_text(bilingual_text, filename="bilingual_cv.pdf")
        self.assertIn("versions", parsed)
        self.assertEqual([v["cv"]["language"] for v in parsed["versions"]], ["fi", "en"])
        fi_c = parsed["versions"][0]["cv"]["content"]
        en_c = parsed["versions"][1]["cv"]["content"]
        self.assertIn("Hei! Olen David", fi_c["summary"])
        self.assertNotIn("Hi! I am David", fi_c["summary"])
        self.assertIn("Hi! I am David", en_c["summary"])
        self.assertNotIn("Hei! Olen David", en_c["summary"])
        self.assertEqual(en_c["email"], "david@example.test")
        self.assertIn("Raskas fyysinen työ", fi_c["skills"])
        self.assertNotIn("Heavy physical work", fi_c["skills"])
        self.assertIn("Heavy physical work", en_c["skills"])
        self.assertNotIn("Raskas fyysinen työ", en_c["skills"])


class CvImportApiTests(unittest.TestCase):
    setUp_server = test_server.JobApiTests.setUp
    stop_server = test_server.JobApiTests.stop_server
    request = test_server.JobApiTests.request

    def setUp(self):
        self.setUp_server()

    def test_parse_endpoint_prefills_without_saving_until_confirmed(self):
        docx_bytes = cv_docx.build_cv_docx({
            "title": "Software Intern",
            "language": "en",
            "content": {
                "full_name": "Sara Koskinen",
                "target_role": "Software Intern",
                "email": "sara@example.test",
                "skills": "Programming: Python, JavaScript",
                "experience": "2025 — Web Intern — Studio Oy\nBuilt accessible forms.",
                "certifications": "First Aid EA1",
            },
        })
        payload = {
            "filename": "Sara_Koskinen_CV.docx",
            "data_base64": base64.b64encode(docx_bytes).decode("ascii"),
        }
        status, parsed = self.request("POST", "/api/cvs/parse", payload)
        self.assertEqual(status, 200)
        self.assertEqual(parsed["cv"]["content"]["full_name"], "Sara Koskinen")
        self.assertIn("Python", parsed["cv"]["content"]["skills"])
        self.assertIn("First Aid EA1", parsed["cv"]["content"]["certifications"])
        # Must NOT have saved to the database yet — user reviews and confirms first
        self.assertEqual(db.list_cvs(1), [])

        # Invalid file type returns a translated error code
        status, err = self.request("POST", "/api/cvs/parse", {
            "filename": "notes.txt",
            "data_base64": base64.b64encode(b"plain text").decode("ascii"),
        })
        self.assertEqual((status, err["code"]), (400, "cv.import_type"))


if __name__ == "__main__":
    unittest.main()
