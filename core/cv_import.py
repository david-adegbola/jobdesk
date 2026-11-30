"""Zero-dependency CV document parser for PDF and DOCX uploads.

Extracts text from uploaded PDF (via pdftotext when available, with a pure-Python fallback) and DOCX
(via zipfile + xml.etree.ElementTree), then parses personal details and CV sections into Jobpult's
structured CV fields for the member to review, edit, and confirm before saving.
"""

import io
import os
import re
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile
import zlib
from pathlib import Path

MAX_UPLOAD_BYTES = 5 * 1024 * 1024          # 5 MB raw file limit
MAX_UNCOMPRESSED_BYTES = 12 * 1024 * 1024   # zip/deflate bomb guard
PARSE_TIMEOUT_SECONDS = 15

CV_FIELDS = (
    "full_name", "target_role", "email", "phone", "location", "links",
    "summary", "education", "experience", "skills", "projects",
    "certifications", "languages", "hobbies", "references",
)

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
URL_RE = re.compile(r"(?:https?://[^\s<>()\"',;]+|(?:www\.|linkedin\.com/|github\.com/)[^\s<>()\"',;]+)", re.I)
PHONE_RE = re.compile(r"(?<!\d)(?:\+\d{1,3}[\s.-]?|0\d{1,2}[\s.-]?)(?:\(?\d{1,4}\)?[\s.-]?){2,4}\d{2,4}(?!\d)")
DATE_RANGE_RE = re.compile(
    r"^(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|"
    r"tammi|helmi|maalis|huhti|touko|kesä|heinä|elo|syys|loka|marras|joulu)[a-zäöå.]*\s+)?\d{4}\s*(?:[-–—/]|to)\s*",
    re.I,
)
MONTH_YEAR_RE = re.compile(r"^\d{1,2}/\d{4}\s*[-–—]", re.I)

FINNISH_LOCATIONS = (
    "finland", "suomi", "helsinki", "espoo", "tampere", "vantaa", "oulu", "turku",
    "jyväskylä", "kuopio", "lahti", "joensuu", "vaasa", "lappeenranta", "pori",
    "rovaniemi", "seinäjoki", "kotka", "kouvola", "hämeenlinna", "mikkeli", "rauma",
)

# Normalized heading -> Jobpult CV section key
HEADING_MAP = {
    # Summary / Profile
    "summary": "summary", "profile": "summary", "professional summary": "summary",
    "personal profile": "summary", "about": "summary", "about me": "summary",
    "objective": "summary", "career objective": "summary", "introduction": "summary",
    "profiili": "summary", "esittely": "summary", "yhteenveto": "summary",
    "minusta": "summary", "tietoja minusta": "summary",
    # Experience
    "experience": "experience", "work experience": "experience", "employment": "experience",
    "employment history": "experience", "professional experience": "experience",
    "work history": "experience", "relevant experience": "experience",
    "career history": "experience", "työkokemus": "experience", "kokemus": "experience",
    # Education
    "education": "education", "academic background": "education", "studies": "education",
    "education and training": "education", "koulutus": "education", "opinnot": "education",
    # Skills
    "skills": "skills", "technical skills": "skills", "key skills": "skills",
    "core skills": "skills", "core competencies": "skills", "competencies": "skills",
    "technologies": "skills", "tools": "skills", "skills and competencies": "skills",
    "taidot": "skills", "osaaminen": "skills", "erityisosaaminen": "skills",
    "ammatillinen osaaminen": "skills", "tekninen osaaminen": "skills",
    # Projects
    "projects": "projects", "projects and research": "projects", "selected projects": "projects",
    "personal projects": "projects", "key projects": "projects", "research": "projects",
    "projektit": "projects", "projektit ja tutkimus": "projects", "tutkimus": "projects",
    # Certifications
    "certifications": "certifications", "certificates": "certifications",
    "certifications and cards": "certifications", "certifications & cards": "certifications",
    "licenses": "certifications", "licences": "certifications",
    "licenses and certifications": "certifications", "qualifications": "certifications",
    "cards": "certifications", "cards and permits": "certifications",
    "sertifikaatit": "certifications", "pätevyydet": "certifications",
    "pätevyydet ja kortit": "certifications", "kortit": "certifications",
    "kortit ja pätevyydet": "certifications", "kortit ja luvat": "certifications", "luvat": "certifications",
    # Languages
    "languages": "languages", "language skills": "languages",
    "kielitaito": "languages", "kielet": "languages",
    # Hobbies
    "hobbies": "hobbies", "interests": "hobbies", "hobbies and interests": "hobbies",
    "activities": "hobbies", "harrastukset": "hobbies", "kiinnostuksen kohteet": "hobbies",
    # References
    "references": "references", "referees": "references",
    "suosittelijat": "references", "suositukset": "references",
}


FI_HEADINGS = {
    "profiili", "esittely", "yhteenveto", "minusta", "tietoja minusta",
    "työkokemus", "kokemus", "koulutus", "opinnot",
    "taidot", "osaaminen", "erityisosaaminen", "ammatillinen osaaminen", "tekninen osaaminen",
    "projektit", "projektit ja tutkimus", "tutkimus",
    "sertifikaatit", "pätevyydet", "pätevyydet ja kortit", "kortit", "kortit ja pätevyydet", "kortit ja luvat", "luvat",
    "kielitaito", "kielet", "harrastukset", "kiinnostuksen kohteet", "suosittelijat", "suositukset",
}


class CvImportError(Exception):
    """Safe, user-facing CV import error."""


# ---------------------------------------------------------------- DOCX extraction

def extract_docx_text(raw_bytes):
    """Extract readable text and hyperlinks from a .docx OOXML archive using only stdlib."""
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise CvImportError("File is too large. Upload a PDF or DOCX up to 5 MB.")
    try:
        zf = zipfile.ZipFile(io.BytesIO(raw_bytes))
    except zipfile.BadZipFile:
        raise CvImportError("Could not read this file. Upload a valid PDF or DOCX document.") from None

    with zf:
        names = set(zf.namelist())
        if "word/document.xml" not in names:
            raise CvImportError("Could not read this file. Upload a valid PDF or DOCX document.")

        total_uncompressed = sum(info.file_size for info in zf.infolist())
        if total_uncompressed > MAX_UNCOMPRESSED_BYTES:
            raise CvImportError("File is too large. Upload a PDF or DOCX up to 5 MB.")

        # Hyperlink targets from document relationships
        urls = []
        rels_map = {}
        if "word/_rels/document.xml.rels" in names:
            try:
                rels_root = ET.fromstring(zf.read("word/_rels/document.xml.rels"))
                for rel in rels_root:
                    if rel.tag.endswith("Relationship"):
                        target = (rel.attrib.get("Target") or "").strip()
                        rid = rel.attrib.get("Id") or ""
                        if target.startswith(("http://", "https://")):
                            rels_map[rid] = target
                            urls.append(target)
            except ET.ParseError:
                pass

        xml_parts = [n for n in sorted(names) if re.fullmatch(r"word/header\d*\.xml", n)]
        xml_parts.append("word/document.xml")

        lines = []
        for part in xml_parts:
            try:
                root = ET.fromstring(zf.read(part))
            except ET.ParseError:
                if part == "word/document.xml":
                    raise CvImportError("Could not read this file. Upload a valid PDF or DOCX document.") from None
                continue
            _walk_docx_element(root, lines, rels_map)

    return "\n".join(lines), urls


def _local_tag(tag):
    return tag.rsplit("}", 1)[-1] if "}" in tag else tag


def _docx_paragraph_text(p_elem):
    parts = []
    for node in p_elem.iter():
        tag = _local_tag(node.tag)
        if tag == "t" and node.text:
            parts.append(node.text)
        elif tag == "tab":
            parts.append("  ")
        elif tag in ("br", "cr"):
            parts.append("\n")
    return "".join(parts)


def _walk_docx_element(elem, lines, rels_map):
    for child in elem:
        tag = _local_tag(child.tag)
        if tag == "body":
            _walk_docx_element(child, lines, rels_map)
        elif tag == "p":
            text = _docx_paragraph_text(child).strip()
            if text:
                lines.extend(line.rstrip() for line in text.splitlines())
            else:
                if lines and lines[-1] != "":
                    lines.append("")
        elif tag == "tbl":
            for tr in child:
                if _local_tag(tr.tag) != "tr":
                    continue
                cell_texts = []
                for tc in tr:
                    if _local_tag(tc.tag) != "tc":
                        continue
                    c_lines = []
                    for p in tc:
                        if _local_tag(p.tag) == "p":
                            t = _docx_paragraph_text(p).strip()
                            if t:
                                c_lines.append(t)
                    if c_lines:
                        cell_texts.append("\n".join(c_lines))
                if len(cell_texts) == 2 and "\n" not in cell_texts[0] and len(cell_texts[0]) <= 36:
                    first = cell_texts[0].rstrip(":")
                    rest = cell_texts[1]
                    lines.append(f"{first}: {rest}" if first else rest)
                else:
                    for cell in cell_texts:
                        lines.extend(cell.splitlines())
            if lines and lines[-1] != "":
                lines.append("")
        else:
            _walk_docx_element(child, lines, rels_map)


# ---------------------------------------------------------------- PDF extraction

def _extract_pdf_pdftotext(raw_bytes):
    exe = shutil.which("pdftotext")
    if not exe:
        return None
    with tempfile.TemporaryDirectory(prefix="jobpult-import-") as tmpdir:
        pdf_path = Path(tmpdir) / "upload.pdf"
        pdf_path.write_bytes(raw_bytes)
        os.chmod(pdf_path, 0o600)
        try:
            proc = subprocess.run(
                [exe, "-enc", "UTF-8", "-nopgbrk", str(pdf_path), "-"],
                stdin=subprocess.DEVNULL,
                capture_output=True,
                timeout=PARSE_TIMEOUT_SECONDS,
            )
        except (OSError, subprocess.TimeoutExpired):
            return None
        if proc.returncode != 0:
            return None
        return proc.stdout.decode("utf-8", errors="replace")


def _decode_pdf_literal(raw):
    """Decode a PDF literal string (...) into Python str."""
    out = bytearray()
    i = 0
    n = len(raw)
    escapes = {ord("n"): 10, ord("r"): 13, ord("t"): 9, ord("b"): 8, ord("f"): 12}
    while i < n:
        b = raw[i]
        if b == 92 and i + 1 < n:           # backslash
            nxt = raw[i + 1]
            if nxt in escapes:
                out.append(escapes[nxt])
                i += 2
            elif nxt in (10, 13):           # line continuation
                i += 2
                if nxt == 13 and i < n and raw[i] == 10:
                    i += 1
            elif 48 <= nxt <= 55:           # octal \ddd
                oct_digits = bytes([nxt])
                j = i + 2
                while j < min(i + 4, n) and 48 <= raw[j] <= 55:
                    oct_digits += bytes([raw[j]])
                    j += 1
                out.append(int(oct_digits, 8) & 0xFF)
                i = j
            else:
                out.append(nxt)
                i += 2
        else:
            out.append(b)
            i += 1
    if out.startswith(b"\xfe\xff"):
        return out[2:].decode("utf-16-be", errors="replace")
    try:
        return out.decode("utf-8")
    except UnicodeDecodeError:
        return out.decode("latin-1", errors="replace")


def _decode_pdf_hex(hex_bytes):
    cleaned = re.sub(rb"\s+", b"", hex_bytes)
    if len(cleaned) % 2 == 1:
        cleaned += b"0"
    try:
        data = bytes.fromhex(cleaned.decode("ascii"))
    except ValueError:
        return ""
    if data.startswith(b"\xfe\xff"):
        return data[2:].decode("utf-16-be", errors="replace")
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("latin-1", errors="replace")


BINARY_STREAM_MARKERS = (
    b"/Subtype /Image", b"/Subtype/Image",
    b"/Subtype /Type1C", b"/Subtype/Type1C",
    b"/Subtype /CIDFontType0C", b"/Subtype/CIDFontType0C",
    b"/Subtype /OpenType", b"/Subtype/OpenType",
    b"/Subtype /XML", b"/Subtype/XML",
    b"/Type /XRef", b"/Type/XRef",
    b"/Type /ObjStm", b"/Type/ObjStm",
    b"/FontFile", b"/Length1", b"/Metadata",
)


def _is_garbled_line(line):
    """Detect binary/font garbage lines that slipped through a PDF stream."""
    s = line.strip()
    if not s:
        return False
    # Control chars (other than tab) are never real CV text
    if any(ord(ch) < 32 and ch != "\t" for ch in s):
        return True
    # Count normal letters/digits/common punctuation vs high-bit / symbol noise
    normal = sum(1 for ch in s if ch.isalnum() or ch in " .,;:-–—/()@+#'\"%&!?•·|[]")
    if len(s) >= 6 and (normal / len(s)) < 0.65:
        return True
    # Dense Latin-1 extended noise (e.g. "5!»yÝg©Ðºr'P") has many non-Finnish high-bit chars
    unusual_hi = sum(1 for ch in s if ord(ch) > 127 and ch not in "äöåÄÖÅéÉèÈüÜñÑ–—•·€’‘“”")
    if len(s) >= 4 and (unusual_hi / len(s)) > 0.25:
        return True
    return False


def _extract_pdf_fallback(raw_bytes):
    """Pure-Python stdlib fallback PDF text extractor for uncompressed and FlateDecode text streams."""
    chunks = []
    urls = []
    for um in re.finditer(rb"/URI\s*\(([^()\\]*(?:\\.[^()\\]*)*)\)", raw_bytes):
        u = _decode_pdf_literal(um.group(1)).strip()
        if u.startswith(("http://", "https://")):
            urls.append(u)

    total_inflated = 0
    for sm in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", raw_bytes, re.S):
        # Inspect the object dictionary immediately preceding `stream` and skip fonts/images/metadata
        header_window = raw_bytes[max(0, sm.start() - 400):sm.start()]
        if any(marker in header_window for marker in BINARY_STREAM_MARKERS):
            continue
        stream_data = sm.group(1)
        data = stream_data
        if len(stream_data) >= 2:
            try:
                inflated = zlib.decompress(stream_data)
                total_inflated += len(inflated)
                if total_inflated > MAX_UNCOMPRESSED_BYTES:
                    break
                data = inflated
            except zlib.error:
                pass
        # Must look like a real PDF content stream with text operators (never match bare single quote)
        if b"BT" not in data or b"ET" not in data or (b"Tj" not in data and b"TJ" not in data):
            continue
        # Reject binary streams that accidentally contain the bytes BT/ET/Tj
        sample = data[:1024]
        ctrl = sum(1 for b in sample if b < 9 or (13 < b < 32) or b > 126)
        if sample and (ctrl / len(sample)) > 0.20:
            continue

        for bt in re.finditer(rb"BT\b(.*?)\bET", data, re.S):
            block = bt.group(1)
            line_parts = []
            pos = 0
            n = len(block)
            in_array = False
            while pos < n:
                ch = block[pos]
                if ch == 91:                # '[' start of TJ array
                    in_array = True
                    pos += 1
                elif ch == 93:              # ']' end of TJ array
                    in_array = False
                    pos += 1
                elif ch == 40:              # '(' literal string
                    depth = 1
                    j = pos + 1
                    while j < n and depth > 0:
                        if block[j] == 92 and j + 1 < n:
                            j += 2
                            continue
                        if block[j] == 40:
                            depth += 1
                        elif block[j] == 41:
                            depth -= 1
                        j += 1
                    line_parts.append(_decode_pdf_literal(block[pos + 1:j - 1]))
                    pos = j
                elif ch == 60 and pos + 1 < n and block[pos + 1] != 60:   # '<hex>'
                    end = block.find(b">", pos + 1)
                    if end == -1:
                        break
                    line_parts.append(_decode_pdf_hex(block[pos + 1:end]))
                    pos = end + 1
                elif in_array and (ch == 45 or 48 <= ch <= 57):           # TJ kerning number
                    j = pos + 1
                    while j < n and (48 <= block[j] <= 57 or block[j] == 46):
                        j += 1
                    try:
                        kern = float(block[pos:j])
                        if kern <= -120 and line_parts and not line_parts[-1].endswith((" ", "\n")):
                            line_parts.append(" ")
                    except ValueError:
                        pass
                    pos = j
                elif block[pos:pos + 2] in (b"Td", b"TD", b"T*", b"Tm"):
                    if line_parts and not line_parts[-1].endswith("\n"):
                        line_parts.append("\n")
                    pos += 2
                else:
                    pos += 1
            cleaned_lines = [ln for ln in "".join(line_parts).splitlines() if not _is_garbled_line(ln)]
            text = "\n".join(cleaned_lines).strip()
            if text:
                chunks.append(text)
    return "\n".join(chunks), urls


def extract_pdf_text(raw_bytes):
    """Extract text and URLs from a PDF file."""
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise CvImportError("File is too large. Upload a PDF or DOCX up to 5 MB.")
    if not raw_bytes.lstrip().startswith(b"%PDF-"):
        raise CvImportError("Could not read this file. Upload a valid PDF or DOCX document.")

    # Always pull /URI links from PDF annotations
    urls = []
    for um in re.finditer(rb"/URI\s*\(([^()\\]*(?:\\.[^()\\]*)*)\)", raw_bytes):
        u = _decode_pdf_literal(um.group(1)).strip()
        if u.startswith(("http://", "https://")) and u not in urls:
            urls.append(u)

    text = _extract_pdf_pdftotext(raw_bytes)
    if text is None or len(text.strip()) < 20:
        fallback_text, fallback_urls = _extract_pdf_fallback(raw_bytes)
        if len(fallback_text.strip()) > len((text or "").strip()):
            text = fallback_text
        for u in fallback_urls:
            if u not in urls:
                urls.append(u)
    return text or "", urls


# ---------------------------------------------------------------- Structured CV parser

def _normalize_heading(line):
    cleaned = re.sub(r"^[•\-\*▪▸►\d.\s]+", "", line.strip())
    cleaned = re.sub(r"[:\-–—_\s]+$", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).casefold()
    return cleaned


def _detect_heading_with_lang(line):
    stripped = line.strip()
    if not stripped or len(stripped) > 48:
        return None, None
    norm = _normalize_heading(stripped)
    sec = HEADING_MAP.get(norm)
    if not sec:
        return None, None
    return sec, ("fi" if norm in FI_HEADINGS else "en")


def _detect_heading(line):
    sec, _ = _detect_heading_with_lang(line)
    return sec


def _detect_language(text):
    low = text.casefold()
    fi_hits = len(re.findall(
        r"\b(työkokemus|koulutus|osaaminen|kielitaito|suosittelijat|harrastukset|sertifikaatit|suomi|helsinki|tampere|turku|vaasa|joensuu)\b",
        low,
    ))
    en_hits = len(re.findall(
        r"\b(experience|education|skills|languages|references|summary|profile|certifications|english|projects)\b",
        low,
    ))
    return "fi" if fi_hits > en_hits else "en"


def _format_link(url):
    u = url.strip().rstrip(".,;)")
    if not u.lower().startswith(("http://", "https://")):
        u = "https://" + u
    low = u.lower()
    if "github.com" in low:
        return f"GitHub: {u}"
    if "linkedin.com" in low:
        return f"LinkedIn: {u}"
    if "gitlab.com" in low:
        return f"GitLab: {u}"
    return u


def _clean_bullet(line):
    return re.sub(r"^[•●◦▪▸►\-–—\*]\s+", "", line.strip())


def _is_entry_start(line):
    return bool(DATE_RANGE_RE.match(line) or MONTH_YEAR_RE.match(line))


def _format_entries(raw_lines):
    """Group experience/project lines into Jobpult blank-line-separated entry blocks."""
    blocks = []
    current = []
    for raw in raw_lines:
        stripped = raw.strip()
        if not stripped:
            if current:
                blocks.append("\n".join(current))
                current = []
            continue
        cleaned = _clean_bullet(stripped)
        if current and _is_entry_start(cleaned):
            blocks.append("\n".join(current))
            current = [cleaned]
        else:
            current.append(cleaned)
    if current:
        blocks.append("\n".join(current))
    return "\n\n".join(blocks)


def _format_paragraphs(raw_lines):
    paras = []
    buf = []
    for raw in raw_lines:
        stripped = raw.strip()
        if not stripped:
            if buf:
                paras.append(" ".join(buf))
                buf = []
        else:
            buf.append(stripped)
    if buf:
        paras.append(" ".join(buf))
    return "\n\n".join(paras)


def _format_list_section(raw_lines):
    out = []
    for raw in raw_lines:
        cleaned = _clean_bullet(raw)
        if cleaned:
            out.append(cleaned)
    return "\n".join(out)


def _looks_like_phone(line):
    # Avoid mistaking date ranges like "2022 - 2025" for phone numbers
    if DATE_RANGE_RE.match(line.strip()) or MONTH_YEAR_RE.match(line.strip()):
        return None
    m = PHONE_RE.search(line)
    if not m:
        return None
    candidate = m.group(0).strip()
    digits = re.sub(r"\D", "", candidate)
    if 7 <= len(digits) <= 15:
        return candidate
    return None


def _looks_like_name(line):
    s = line.strip()
    if not s or len(s) > 60 or "@" in s or "http" in s.lower() or re.search(r"\d", s):
        return False
    words = s.split()
    if not (2 <= len(words) <= 5):
        return False
    if _detect_heading(s):
        return False
    return True


def _split_bilingual_lines(raw_lines):
    """If a document contains both a Finnish CV and an English CV (at least 2 shared section types in
    both languages), split it cleanly at the boundary between the two languages. Returns a list of
    (forced_lang, lines) chunks, or None when the document is single-language."""
    headings = []
    for idx, line in enumerate(raw_lines):
        sec, hlang = _detect_heading_with_lang(line)
        if sec:
            headings.append((idx, sec, hlang))
    fi_secs = {sec for _, sec, hlang in headings if hlang == "fi"}
    en_secs = {sec for _, sec, hlang in headings if hlang == "en"}
    if len(fi_secs & en_secs) < 2:
        return None

    first_lang = headings[0][2]
    second_lang = "en" if first_lang == "fi" else "fi"
    second_start = next((idx for idx, _, hlang in headings if hlang == second_lang), None)
    if second_start is None:
        return None

    # Walk backwards from the first heading of the second language to include its header (name/role/contact)
    # Stop right after the last section of the first language, or at a repeated name line.
    prev_heading_idx = max((idx for idx, _, hlang in headings if hlang == first_lang and idx < second_start), default=0)
    first_name = next((ln.strip().casefold() for ln in raw_lines[:headings[0][0]] if _looks_like_name(ln)), "")
    split_at = second_start
    if first_name:
        for i in range(prev_heading_idx + 1, second_start):
            if raw_lines[i].strip().casefold() == first_name:
                split_at = i
                break
    return [(first_lang, raw_lines[:split_at]), (second_lang, raw_lines[split_at:])]


def _parse_single_cv_lines(raw_lines, extra_urls=None, filename="", forced_lang=None):
    """Parse one single-language CV's lines into Jobpult's structured CV dict."""
    text = "\n".join(raw_lines)
    content = {k: "" for k in CV_FIELDS}
    lang = forced_lang or _detect_language(text)

    # Split into header lines (before first section heading) and named sections
    header_lines = []
    sections = []
    current_sec = None
    current_lines = []
    for line in raw_lines:
        sec = _detect_heading(line)
        if sec:
            if current_sec:
                sections.append((current_sec, current_lines))
            current_sec = sec
            current_lines = []
        elif current_sec is None:
            header_lines.append(line)
        else:
            current_lines.append(line)
    if current_sec:
        sections.append((current_sec, current_lines))

    # ---- 1. Personal information from header (with full-document fallback for email/phone/links)
    header_text = "\n".join(header_lines)
    em = EMAIL_RE.search(header_text) or EMAIL_RE.search(text)
    if em:
        content["email"] = em.group(0)

    for line in header_lines:
        if not content["phone"]:
            ph = _looks_like_phone(line)
            if ph:
                content["phone"] = ph

    seen_urls = []
    for u in list(extra_urls or []) + URL_RE.findall(header_text):
        cleaned_u = u.strip().rstrip(".,;)")
        if cleaned_u.lower().startswith("mailto:"):
            continue
        norm_u = cleaned_u.lower().removeprefix("https://").removeprefix("http://").rstrip("/")
        if norm_u and norm_u not in {s[0] for s in seen_urls}:
            seen_urls.append((norm_u, _format_link(cleaned_u)))
    if seen_urls:
        content["links"] = "\n".join(item[1] for item in seen_urls[:6])

    # Explicit contact labels in header, plus heuristic name / role / location
    candidate_header = []
    for raw in header_lines:
        s = raw.strip()
        if not s:
            continue
        # Strip inline labelled contact rows (Location: Helsinki, Phone: ..., Email: ...)
        lm = re.match(r"^(location|sijainti|paikkakunta|address|osoite)\s*:\s*(.+)$", s, re.I)
        if lm and not content["location"]:
            content["location"] = lm.group(2).strip()
            continue
        if re.match(r"^(phone|puhelin|tel|email|sähköposti|links?|linkit)\s*:", s, re.I):
            continue
        # Handle single-line pipe/dot contact bars like "Helsinki, Finland | +358 40 ... | a@b.fi"
        if ("|" in s or "·" in s) and (EMAIL_RE.search(s) or _looks_like_phone(s)):
            for part in re.split(r"\s*[|·•]\s*", s):
                p = part.strip()
                if not p or EMAIL_RE.search(p) or _looks_like_phone(p) or URL_RE.search(p):
                    continue
                if not content["location"] and any(loc in p.casefold() for loc in FINNISH_LOCATIONS):
                    content["location"] = p
            continue
        if EMAIL_RE.search(s) or URL_RE.search(s) or _looks_like_phone(s):
            continue
        candidate_header.append(s)

    for s in candidate_header:
        if not content["full_name"] and _looks_like_name(s):
            content["full_name"] = s
            continue
        if not content["location"] and len(s) <= 60 and any(loc in s.casefold() for loc in FINNISH_LOCATIONS):
            content["location"] = s
            continue
        if content["full_name"] and not content["target_role"] and len(s) <= 80 and not re.search(r"\d{4}", s):
            content["target_role"] = s

    # ---- 2. Populate sections
    grouped = {}
    for sec, lines in sections:
        grouped.setdefault(sec, []).extend(lines + [""])

    if "summary" in grouped:
        content["summary"] = _format_paragraphs(grouped["summary"])
    if "education" in grouped:
        content["education"] = _format_list_section(grouped["education"])
    if "experience" in grouped:
        content["experience"] = _format_entries(grouped["experience"])
    if "projects" in grouped:
        content["projects"] = _format_entries(grouped["projects"])
    if "certifications" in grouped:
        content["certifications"] = _format_list_section(grouped["certifications"])
    if "languages" in grouped:
        content["languages"] = _format_list_section(grouped["languages"])
    if "hobbies" in grouped:
        content["hobbies"] = _format_paragraphs(grouped["hobbies"])
    if "references" in grouped:
        content["references"] = _format_list_section(grouped["references"])

    if "skills" in grouped:
        skill_lines, extra_certs, extra_langs = [], [], []
        for raw in grouped["skills"]:
            cleaned = _clean_bullet(raw)
            if not cleaned:
                continue
            lm = re.match(r"^([^:]{1,30}):\s*(.+)$", cleaned)
            if lm:
                k_low = lm.group(1).strip().casefold()
                if any(w in k_low for w in ("card", "cert", "kort", "lupa", "pätevy")):
                    extra_certs.append(lm.group(2).strip())
                    continue
                if any(w in k_low for w in ("lang", "kiel")):
                    extra_langs.append(lm.group(2).strip())
                    continue
            skill_lines.append(cleaned)
        content["skills"] = "\n".join(skill_lines)
        if extra_certs and not content["certifications"]:
            content["certifications"] = "\n".join(extra_certs)
        if extra_langs and not content["languages"]:
            content["languages"] = "\n".join(extra_langs)

    # If no headings were detected at all, put the body into summary so the user never loses text
    if not sections:
        body_lines = [line for line in raw_lines if line.strip() and line.strip() != content["full_name"]]
        content["summary"] = _format_paragraphs(body_lines)

    # Trim each field to Jobpult's per-field safety limit
    for k in CV_FIELDS:
        content[k] = content[k].strip()[:14_000]

    stem = Path(filename).stem if filename else ""
    clean_stem = re.sub(r"[_\-]+", " ", stem).strip()
    title = (content["target_role"] or clean_stem or "Imported CV")[:100]

    extracted = [k for k in CV_FIELDS if content[k]]
    return {
        "cv": {"title": title, "language": lang, "content": content},
        "extracted_fields": extracted,
        "filename": Path(filename).name if filename else "",
    }


def parse_cv_text(text, extra_urls=None, filename=""):
    """Parse raw CV plain text into Jobpult's structured CV dict (splitting bilingual FI+EN CVs cleanly)."""
    raw_lines = [line.rstrip() for line in (text or "").replace("\r\n", "\n").replace("\r", "\n").splitlines()]
    non_empty = [line.strip() for line in raw_lines if line.strip()]
    if len(" ".join(non_empty)) < 25:
        raise CvImportError(
            "No readable text was found in this file. Scanned image PDFs aren't supported — try a text-based PDF or DOCX."
        )

    bilingual = _split_bilingual_lines(raw_lines)
    if bilingual:
        parsed_versions = [
            _parse_single_cv_lines(chunk, extra_urls=extra_urls, filename=filename, forced_lang=chunk_lang)
            for chunk_lang, chunk in bilingual
        ]
        # Share contact info across both versions if only one half repeated the contact header
        shared_keys = ("full_name", "email", "phone", "location", "links")
        for key in shared_keys:
            val = next((pv["cv"]["content"][key] for pv in parsed_versions if pv["cv"]["content"][key]), "")
            if val:
                for pv in parsed_versions:
                    if not pv["cv"]["content"][key]:
                        pv["cv"]["content"][key] = val
                        if key not in pv["extracted_fields"]:
                            pv["extracted_fields"].append(key)
        primary = parsed_versions[0]
        return {
            **primary,
            "versions": [
                {"cv": pv["cv"], "extracted_fields": pv["extracted_fields"]}
                for pv in parsed_versions
            ],
        }

    return _parse_single_cv_lines(raw_lines, extra_urls=extra_urls, filename=filename)


def parse_cv_file(filename, raw_bytes):
    """Validate and parse an uploaded PDF or DOCX CV file."""
    if not isinstance(raw_bytes, (bytes, bytearray)) or not raw_bytes:
        raise CvImportError("Choose a PDF or DOCX file to upload.")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise CvImportError("File is too large. Upload a PDF or DOCX up to 5 MB.")
    ext = Path(filename or "").suffix.lower()
    if ext == ".pdf" or (not ext and raw_bytes.lstrip().startswith(b"%PDF-")):
        text, urls = extract_pdf_text(bytes(raw_bytes))
    elif ext == ".docx" or (not ext and raw_bytes.startswith(b"PK\x03\x04")):
        text, urls = extract_docx_text(bytes(raw_bytes))
    else:
        raise CvImportError("Only PDF and DOCX files are supported.")
    return parse_cv_text(text, extra_urls=urls, filename=filename)
