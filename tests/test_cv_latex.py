import unittest

import cv_latex


class CvLatexTests(unittest.TestCase):
    def test_example_cv_has_fictional_content(self):
        cv = cv_latex.example_cv()
        self.assertEqual(cv["language"], "en")
        self.assertEqual(cv["content"]["full_name"], "Alex Example")
        self.assertTrue(cv["content"]["email"].endswith(".test"))
        self.assertEqual(cv["content"]["phone"], "+358 00 000 0000")
        self.assertGreater(len(cv["content"]["experience"].splitlines()), 5)
        self.assertIn("2025: Sales dashboard project", cv["content"]["projects"])
        text = " ".join(cv["content"].values()).lower()
        for word in ("forest", "metsä", "tree"):              # the sample fits any field
            self.assertNotIn(word, text)

    def test_latex_special_characters_are_escaped(self):
        self.assertEqual(cv_latex.escape_latex(r"A&B_#1 100% \input{x}"),
                         r"A\&B\_\#1 100\% \textbackslash{}input\{x\}")

    def test_flattened_experience_entries_keep_their_own_dates_and_details(self):
        blocks = cv_latex._experience_blocks(
            "Aug 2025--Oct 2025 — Field Assistant — Example Oy\n"
            "Collected field data.\n"
            "Jun 2024--Aug 2024 — Research Intern — Example University\n"
            "Supported measurements.")
        self.assertEqual(blocks, [
            ["Aug 2025--Oct 2025 — Field Assistant — Example Oy", "Collected field data."],
            ["Jun 2024--Aug 2024 — Research Intern — Example University", "Supported measurements."]])

    def test_a_colon_in_a_one_line_entry_does_not_start_a_new_entry(self):
        blocks = cv_latex._experience_blocks(
            "Nov 2024--Aug 2026 — Volunteer, Example Association, Example Town: sound and video every weekend.")
        self.assertEqual(len(blocks), 1)

    def test_pdf_filenames_are_safe_and_have_one_extension(self):
        self.assertEqual(cv_latex.safe_filename("Ä CV / #1"), "CV-1.pdf")
        self.assertEqual(cv_latex.download_name("Alex Example", "Cover Letter", "Data Analyst"),
                         "Alex-Example-Cover-Letter-Data-Analyst.pdf")


if __name__ == "__main__":
    unittest.main()
