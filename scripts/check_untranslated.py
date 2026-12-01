#!/usr/bin/env python3
"""Lists string literals in the front end that look like English words shown to people, outside the dictionaries.

    python3 scripts/check_untranslated.py            # a report; it never fails the build

A heuristic, not a parser: it flags quoted text with two or more words in it (or a capitalised single word) that is
not a dictionary key, a CSS class, a URL, a selector or an attribute name. Some hits are fine (a comment, a code value
that is never shown); read the list and move real interface text into static/i18n/en.js and fi.js.
"""

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = sorted([*ROOT.glob("static/*.js"), *ROOT.glob("static/pages/*.js")])
STRING = re.compile(r'"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`')
SKIP = re.compile(r"""^(
      [a-z][\w-]*(\.[\w-]+)+          # a dictionary key, a.b.c
    | [\w\s.:#\[\]="'>*-]*            # classes, selectors, attribute names
    | (https?:|mailto:|/|\#/|\./).*   # addresses and paths
    | .*\$\{[^}]*\}.*                 # a template that only assembles values
)$""", re.X)
ENGLISH = re.compile(r"\b(the|a|an|and|or|to|of|in|on|for|with|your|you|is|are|not|no|this|that|it|by|from|at|as|be|can|yet|more)\b", re.I)


def looks_english(text):
    if not re.search(r"[A-Za-z]{3}", text):
        return False
    words = re.findall(r"[A-Za-z']+", text)
    return (len(words) >= 2 and ENGLISH.search(text)) or (len(words) == 1 and text[:1].isupper() and len(text) > 3)


def main():
    hits = []
    for path in FILES:
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            stripped = line.strip()
            if stripped.startswith(("//", "*", "import ", "export {")):
                continue
            code = line.split(" // ")[0]
            for m in STRING.finditer(code):
                text = m.group(1) if m.group(1) is not None else m.group(2)
                before = code[:m.start()]
                if re.search(r"\bt\(\s*$|has\(\s*$|querySelector(All)?\(\s*$|class:\s*$|[\w-]+=\s*$", before):
                    continue
                if re.search(r"\[\s*$", before) and re.match(r'\s*,\s*"', code[m.end():]):
                    continue                  # an ["English", "Suomi"] pair, as in static/labels.js
                if SKIP.match(text) or not looks_english(text):
                    continue
                hits.append((path.relative_to(ROOT), number, text[:90]))
    for path, number, text in hits:
        print(f"{path}:{number}: {text}")
    print(f"{len(hits)} possible untranslated strings", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
