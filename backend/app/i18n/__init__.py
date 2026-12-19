"""
Telugu and Hindi for the texts the API writes: scan reasons, errors, complaint updates.

The code and the database keep English. A route translates its answer just before sending it, so old
records are shown in the current language too. messages.json holds each English text with its Telugu and
Hindi; {placeholders} stand for the parts that change. Names that start with n match numbers only.
Text that is not in the file, such as what a user typed, is returned unchanged.
"""
import json
import re
from functools import lru_cache
from pathlib import Path
from typing import Any, Iterable, List, NamedTuple, Optional, Tuple

from fastapi import Request

LANGUAGES = ("en", "te", "hi")
MESSAGES_FILE = Path(__file__).with_name("messages.json")
MAX_TEXT = 20_000     # longer text is not one of ours
_FIELD = re.compile(r"\{(\w+)\}")


class _Template(NamedTuple):
    start: str        # the fixed text before the first placeholder, for a quick check
    pattern: re.Pattern
    sentence: re.Pattern    # the same, at the start of a longer text
    texts: dict


def get_language(request: Request) -> str:
    """The language chosen in the app, which sends it as Accept-Language. English if there is none."""
    first = request.headers.get("accept-language", "").split(",")[0].split(";")[0]
    language = first.split("-")[0].strip().lower()
    return language if language in LANGUAGES else "en"


@lru_cache(maxsize=1)
def _catalogue() -> Tuple[dict, List[_Template]]:
    exact, templates = {}, []
    for entry in json.loads(MESSAGES_FILE.read_text(encoding="utf-8")):
        english = entry["en"]
        exact[english] = entry
        parts = _FIELD.split(english)
        pattern = "".join(
            re.escape(part) if i % 2 == 0 else rf"(?P<{part}>[\d.,]+%?)" if part.startswith("n") and part[1:] in ("", "2")
            else rf"(?P<{part}>.+?)" for i, part in enumerate(parts))
        templates.append(_Template(
            parts[0], re.compile(pattern, re.DOTALL), re.compile(pattern + r"(?=\s|$)", re.DOTALL), entry))
    templates.sort(key=lambda t: -len(t.texts["en"]))     # the most specific text wins
    return exact, templates


def _fill(template: _Template, match: re.Match, lang: str) -> str:
    values = {name: "; ".join(translate(part, lang) for part in value.split("; ")) for name, value in match.groupdict().items()}
    return _FIELD.sub(lambda m: values[m.group(1)], template.texts[lang])


def _sentences(text: str, lang: str) -> Tuple[List[str], str]:
    """Translates known texts from the start, one after the other. Returns them and the unknown rest."""
    done, rest = [], text
    while rest:
        for template in _catalogue()[1]:
            match = template.sentence.match(rest) if rest.startswith(template.start) else None
            if match:
                done.append(_fill(template, match, lang))
                rest = rest[match.end():].lstrip(" ")
                break
        else:
            break
    return done, rest


def translate(text: Optional[str], lang: str, cut: bool = False) -> Optional[str]:
    """
    `text` in `lang`, or unchanged if it is not a known text.
    `cut` is for text that was shortened when it was stored: the half sentence at the end is replaced by "…".
    """
    if not text or lang == "en" or lang not in LANGUAGES or len(text) > MAX_TEXT:
        return text
    exact, templates = _catalogue()
    if text in exact:
        return exact[text][lang]
    # Several texts in a row first: a placeholder could otherwise swallow the sentences after it
    done, rest = _sentences(text, lang)
    if done and not rest:
        return " ".join(done)
    for template in templates:
        match = template.pattern.fullmatch(text) if text.startswith(template.start) else None
        if match:
            return _fill(template, match, lang)
    if done:
        return " ".join([*done, "…" if cut else rest])
    label, colon, detail = text.partition(": ")
    if colon and label in exact or colon and any(t.pattern.fullmatch(label) for t in templates if label.startswith(t.start)):
        return f"{translate(label, lang)}: {translate(detail, lang)}"
    return text


def localize(data: Any, lang: str, fields: Iterable[str]) -> Any:
    """A copy of `data` in which every text under one of these field names is translated, at any depth."""
    fields = frozenset(fields)

    def walk(value: Any, chosen: bool) -> Any:
        if isinstance(value, dict):
            return {key: walk(item, key in fields) for key, item in value.items()}
        if isinstance(value, list):
            return [walk(item, chosen) for item in value]
        return translate(value, lang) if chosen and isinstance(value, str) else value

    return data if lang == "en" else walk(data, False)
