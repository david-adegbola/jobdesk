"""CV helpers shared by the CV pages: the sample CV, LaTeX escaping, how experience text splits into entries,
and download file names. The PDFs themselves are built by cv_pdf.py (JobDesk's own template)."""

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
        "title": "My Forestry CV",
        "language": "en",
        "content": {
            "full_name": "Alex Example",
            "email": "alex@example.test",
            "phone": "+358 00 000 0000",
            "location": "Helsinki, Finland",
            "target_role": "Forestry Research Assistant",
            "summary": (
                "I am a forestry student interested in forest measurement, field research and "
                "practical work outdoors. This sample profile shows how a short introduction "
                "can connect relevant studies with the kind of role being sought.\n\n"
                "I enjoy careful, hands-on work and working as part of a team. I am ready to "
                "learn new tools, follow safety instructions and contribute wherever my "
                "experience is useful."
            ),
            "education": (
                "2024--present: MSc, Forest Sciences, Example University\n"
                "2021--2024: BSc, Natural Resources, Example University\n"
                "2018--2021: Upper secondary education, Example College"
            ),
            "skills": (
                "Field work: Forest measurement, plot surveys and sample collection\n"
                "GIS: QGIS, map reading and basic spatial data handling\n"
                "Data: Careful recording, spreadsheet use and quality checks\n"
                "Safety: Following site instructions and using protective equipment\n"
                "Communication: Clear field notes and teamwork"
            ),
            "certifications": "Example safety training (replace with your own qualifications)",
            "languages": "English (fluent); Finnish (intermediate)",
            "experience": (
                "May 2025--Aug 2025 — Forest Research Assistant — Example Forestry Ltd\n"
                "Measured sample plots and recorded tree species, diameter and condition.\n"
                "Checked field equipment before and after each survey day.\n"
                "Entered observations and reviewed records for missing information.\n"
                "Worked with a small field team and followed site safety procedures.\n"
                "Tags: forest-measurement,field-research,gis\n\n"
                "Jun 2024--Aug 2024 — Summer Worker — Example Forest Services\n"
                "Helped prepare field sites and organize maps, equipment and supplies.\n"
                "Recorded work progress and reported issues to the supervisor.\n"
                "Completed outdoor tasks in changing weather conditions.\n\n"
                "May 2023--Aug 2023 — Forestry Intern — Example Woodland Cooperative\n"
                "Assisted with stand assessments across privately managed forest properties.\n"
                "Identified common tree species and noted signs of damage or disease.\n"
                "Helped mark treatment areas and prepared clear notes for the forester.\n"
                "Compared field observations with management plans and map records.\n"
                "Communicated respectfully with landowners during scheduled site visits.\n\n"
                "Jun 2022--Aug 2022 — Field Survey Volunteer — Example Nature Group\n"
                "Joined supervised surveys to record habitat features and forest structure.\n"
                "Used a shared checklist to keep observations consistent between sites.\n"
                "Photographed selected features and linked images to field note references.\n"
                "Checked collected forms for missing values before leaving each location.\n"
                "Summarized survey days and equipment needs for the volunteer coordinator."
            ),
            "projects": (
                "2024: Forest inventory project — Example University\n"
                "Collected sample data, checked measurements and summarized results for a course report.\n"
                "Compared plot-level results and described likely sources of measurement variation.\n"
                "Presented the findings with a map and concise recommendations for follow-up.\n\n"
                "2023: Habitat mapping project — Example University\n"
                "Prepared a simple GIS map from field observations and public spatial data.\n"
                "Reviewed coordinate accuracy and used a consistent legend for habitat classes.\n"
                "Documented the workflow so classmates could reproduce the final map.\n\n"
                "2022: Forest growth data exercise — Example University\n"
                "Organized repeated tree measurements into a consistent spreadsheet.\n"
                "Calculated simple changes in diameter and checked values against field notes.\n"
                "Created clear charts and explained limitations in the small sample.\n\n"
                "2021: Forest ecology field report — Example College\n"
                "Recorded plant communities and site conditions during supervised field visits.\n"
                "Compared observations across locations and connected findings to course material.\n"
                "Prepared a short report with a site sketch, species list and practical conclusions."
            ),
            "hobbies": "Hiking, nature photography and volunteering.",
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
