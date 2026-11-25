"""Explainable job matching and blocker detection.

Match: each of a member's CVs is a "role" whose keywords come from the CV itself (server.cv_roles).
Score = (matched keywords + 3 x those also in the job title) / min(keywords, 10) for a title, or
/ min(keywords, 25) once the full ad is read (a long ad would otherwise give every role 100), capped at 100.
Ties go to the role that matches the title, then to the one with more matched words. Matching allows
Finnish case endings and compounds (word_matches). The matched words are shown, so every score can be checked by eye.

Blockers: requirements an ad states that a given list of facts says the person lacks ("not_held",
"not_confirmed"), plus some the ads often ask for, such as a C licence and fluent Finnish.
"""

import re

# The word helpers live in core/text.py (shared with the Flask app); re-exported here so
# match.tokens, match.stem, match.word_matches and the word lists keep working everywhere.
from core.text import (BOILERPLATE, COMPOUND_MIN, STOP_STEMS, STOPWORDS, WORD,  # noqa: F401
                       KeywordIndex, WordIndex, stem, tokens, word_matches)

# label -> (facts key or None, regex). A blocker only counts if the facts say the person lacks it.
BLOCKERS = [
    ("welding", "welding", r"hitsa|welding|welder"),
    ("welding certificate", "welding certificates", r"hitsauspätevyy|hitsaussertifik|welding certif"),
    ("hot-work card", "hot-work card", r"tulityö|hot[- ]work"),
    ("forklift card", "forklift card", r"trukki|trukin|forklift"),
    ("reading drawings", "reading drawings", r"piirustu|drawings|blueprint"),
    ("B licence", "B driving licence",
     r"\bb-(?:ajo)?kort|(?<![c-])\bajokortti|driving licen[cs]e|driver'?s licen[cs]e|ajokortillinen"),
    ("C licence", None, r"\bc-(?:ajo)?kort|\bce-(?:ajo)?kort|c-kortillinen|\bc licen[cs]e"),
    ("fluent Finnish", None,
     r"sujuva\w* suome|hyvä\w* suomen kiel|erinomai\w* suomen kiel|fluent finnish|native finnish|"
     r"suomen kielen taito on (?:edellytys|välttämätön)"),
    ("electrician qualification", None, r"sähköasentaja|sähköpätevyy|sähköalan tutkin"),
    ("electrical safety card", None, r"sähkötyöturvallisuu|sfs ?6002|electrical safety (?:card|training)"),
    ("first aid card", None, r"\bea ?1\b|ensiapukortti|ensiapukoulutus|first aid"),
    ("1+ years' experience", None,
     r"at least (?:one|two|three|\d+) years?\b|\b\d+\+? years?(?:'|’)? (?:of )?(?:relevant |similar |work )?experience|"
     r"(?:one|two|three) years? of (?:relevant |similar |work )?experience|"
     r"vähintään (?:vuoden|\d+ vuoden|kahden|kolmen)|(?:usean|useamman) vuoden (?:työ)?kokemus"),
    ("vocational qualification", None,
     r"vocational (?:education|qualification|degree)|technical/vocational|ammatillinen (?:tutkinto|koulutus)|"
     r"alan (?:ammatillinen|perus)tutkinto|alalle soveltuva koulutus"),
    ("brush saw experience", None, r"raivaussah|brush ?saw|clearing saw"),
    ("chainsaw", None, r"moottorisah|chain ?saw"),
    ("forest machine operator qualification", None, r"metsäkoneenkuljettaj|forest machine operator"),
    ("forestry degree", None,
     r"metsä\w* \w*tutkin|metsätalousinsinöö|metsänhoitaj|metsätieteiden|forestry degree|degree in forestry|"
     r"(?:bsc|msc|bachelor|master)\W+(?:\w+\W+)?forestry"),
]


FULL_AD_WORDS = 60   # fewer words than this = a title or short listing, so the smaller cap is used
TITLE_WEIGHT = 3   # a skill word that matches the job title is the strongest sign of the right CV


def match(text, roles, title=""):
    """Score every role against an ad; best first. Each result lists the matched words.
    A skill word that also matches a word in the job title counts 1 + TITLE_WEIGHT times."""
    words = {w for w in tokens(text) if w not in STOPWORDS}
    title_words = {w for w in tokens(title) if w not in STOPWORDS}
    cap = 10 if len(words) < FULL_AD_WORDS else 25
    results = []
    for r in roles:
        # The CV's skill words, indexed once and kept on the role for the rest of this request: an ad is then
        # matched word by word (the same result as word_matches on every pair, a thousand times faster)
        if "_keyword_index" not in r:
            r["_keyword_index"] = KeywordIndex(set(r["keywords"].values()))
        matched = r["_keyword_index"].matched(words)
        hit, in_title = [], 0
        for kw in sorted(matched):
            hit.append(kw)
            in_title += any(w in title_words for w in matched[kw])
        base = max(1, min(len(r["keywords"]), cap))
        results.append({"slug": r["slug"], "score": min(100, round(100 * (len(hit) + TITLE_WEIGHT * in_title) / base)), "words": hit,
                        "in_title": in_title})
    results.sort(key=lambda x: (-x["score"], -x["in_title"], -len(x["words"]), x["slug"]))
    return results


def blockers(text, facts):
    lacking = {x.lower() for x in facts.get("not_held", []) + facts.get("not_confirmed", [])}
    t = (text or "").lower()
    found = []
    for label, fact, pattern in BLOCKERS:
        if fact and fact.lower() not in lacking:
            continue          # the fact changed (they have it now), so it's no longer a blocker
        if re.search(pattern, t):
            found.append(label)
    return found
