"""CV helpers shared by the CV pages: the sample CV, LaTeX escaping, how experience text splits into entries,
and download file names. The PDFs themselves are built by cv_pdf.py (Jobpult's own template)."""

import re


class PdfBuildError(Exception):
    """A CV could not be compiled with the installed LaTeX toolchain."""


LATEX_ESCAPES = {
    "\\": r"\textbackslash{}",
    "{": r"\{",
    "}": r"\}",
    "#": r"\#",
    "$": r"\$",
    "%": r"\%",
    "&": r"\&",
    "_": r"\_",
    "~": r"\textasciitilde{}",
    "^": r"\textasciicircum{}",
}


def example_cv():
    return {
        "title": "My CV",
        "language": "en",
        "content": {
            "full_name": "Alex Example",
            "email": "alex@example.test",
            "phone": "+358 00 000 0000",
            "location": "Helsinki, Finland",
            "target_role": "Junior Data Analyst",
            "summary": (
                "I am a business information technology student who likes turning everyday data "
                "into clear decisions. This sample profile shows how a short introduction can "
                "connect relevant studies and work with the kind of role being sought.\n\n"
                "I work carefully, ask questions early and enjoy explaining results to people "
                "who don't work with numbers. I am ready to learn new tools and contribute "
                "wherever my experience is useful."
            ),
            "education": (
                "2023--present: Bachelor of Business Administration, Business Information Technology, "
                "Example University of Applied Sciences\n"
                "2019--2022: Upper secondary education, Example College"
            ),
            "skills": (
                "Data: Excel (pivot tables, lookups), SQL basics, Power BI\n"
                "Programming: Python basics (pandas), version control with Git\n"
                "Customer service: Face-to-face and phone service, handling feedback\n"
                "Teamwork: Shared deadlines, clear handovers and meeting notes\n"
                "Communication: Short reports and charts for non-specialists"
            ),
            "certifications": "Example first aid course (replace with your own qualifications)",
            "languages": "English (fluent); Finnish (intermediate)",
            "experience": (
                "May 2025--Aug 2025 — Data Analysis Intern — Example Logistics Oy\n"
                "Cleaned and combined delivery data from three spreadsheets into one report.\n"
                "Built a weekly Power BI dashboard of late deliveries for the team lead.\n"
                "Checked figures against the source system and documented each step.\n"
                "Presented the findings to the team in a short monthly meeting.\n"
                "Tags: excel,power-bi,reporting\n\n"
                "Jun 2024--Aug 2024 — Customer Service Assistant — Example Retail Oy\n"
                "Served customers at the checkout and information desk in English and Finnish.\n"
                "Handled returns and recorded customer feedback for the store manager.\n"
                "Kept shelves and stock counts up to date during busy summer weeks.\n\n"
                "Sep 2023--May 2024 — Event Volunteer — Example Student Union\n"
                "Helped plan and run welcome events for new international students.\n"
                "Kept the sign-up list and budget spreadsheet up to date.\n"
                "Answered questions from students by email and at the info stand.\n\n"
                "Jun 2022--Aug 2022 — Summer Worker — Example City Parks Department\n"
                "Maintained public parks and playgrounds as part of a small team.\n"
                "Followed safety instructions and used protective equipment.\n"
                "Reported damage and repair needs to the supervisor each day."
            ),
            "projects": (
                "2025: Sales dashboard project — Example University of Applied Sciences\n"
                "Built a dashboard of monthly sales by region from a public sample dataset.\n"
                "Wrote SQL queries to prepare the data and checked totals against the source.\n"
                "Presented the dashboard with three concrete recommendations.\n\n"
                "2024: Customer survey analysis — Example University of Applied Sciences\n"
                "Cleaned 300 survey answers and grouped open comments into themes.\n"
                "Summarised the results in charts and a two-page report for the course client.\n\n"
                "2023: Budget tracker in Python — personal project\n"
                "Wrote a small script that reads bank-statement exports and groups spending.\n"
                "Documented how to run it so classmates could reuse it."
            ),
            "hobbies": "Running, board games and volunteering.",
            "links": "Portfolio: https://example.com",
        },
    }


def escape_latex(value):
    return "".join(LATEX_ESCAPES.get(character, character) for character in value)


def _rows(value):
    return [line.strip() for line in value.splitlines() if line.strip()]


def _paragraphs(value):
    paragraphs = []
    for block in re.split(r"\n\s*\n", value.strip()):
        lines = [line.strip() for line in block.splitlines() if line.strip()]
        if lines:
            paragraphs.append(" ".join(lines))
    return paragraphs


def _experience_blocks(value):
    """Experience text split into entries: a blank line, or a line with a date before its separator
    ("2024: ...", "May 2025 — ..."), starts a new one."""
    blocks = []
    current = []
    blank_line = False

    def finish():
        if current:
            blocks.append(current.copy())
            current.clear()

    for raw_line in value.splitlines():
        line = raw_line.strip()
        if not line:
            blank_line = True
            continue
        is_dated_heading = any(
            separator in line
            and bool(re.search(r"\d", line.partition(separator)[0]))
            for separator in (": ", " — ", " – ")
        )
        if current and (blank_line or is_dated_heading):
            finish()
        current.append(line)
        blank_line = False
    finish()
    return blocks


def download_name(*parts, extension="pdf"):
    """File names HR systems handle well: full name, document type, job title; ASCII, words joined by
    hyphens, no spaces. e.g. Alex-Example-Cover-Letter-Data-Analyst-Trainee.pdf"""
    import unicodedata
    text = unicodedata.normalize("NFKD", " ".join(p for p in parts if p)).encode("ascii", "ignore").decode()
    words = re.findall(r"[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*", text)
    return ("-".join(words)[:120] or "document") + "." + extension


def safe_filename(value):
    name = re.sub(r"[^A-Za-z0-9._-]+", "-", value).strip("-._")
    return (name[:80] or "cv") + ".pdf"
