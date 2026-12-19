"""Keeps tokens, password hashes and API keys out of every log line, including uvicorn's access log."""
import logging
import re
import traceback

from pydantic import SecretStr

from backend.app.config import settings

HIDDEN = "[hidden]"
SECRET_SETTINGS = ("JWT_SECRET", "VIRUSTOTAL_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY",
                   "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SMTP_PASSWORD")
_PATTERNS = (
    (re.compile(r"eyJ[\w-]+\.[\w-]+\.[\w-]+"), HIDDEN),                        # a login token (JWT)
    (re.compile(r"\$2[abxy]\$\d\d\$[./A-Za-z0-9]{53}"), HIDDEN),               # a bcrypt hash
    (re.compile(r"(?i)\b(token|password|otp|api_?key)=[^\s&\"']+"), r"\1=" + HIDDEN),   # in an address
)
_plain_factory = logging.getLogRecordFactory()


def secret_values() -> list:
    """The secrets this server is configured with."""
    values = (getattr(settings, name) for name in SECRET_SETTINGS)
    return [v for v in (v.get_secret_value() if isinstance(v, SecretStr) else v for v in values) if v and len(v) >= 6]


def redact(text: str) -> str:
    for value in secret_values():
        text = text.replace(value, HIDDEN)
    for pattern, replacement in _PATTERNS:
        text = pattern.sub(replacement, text)
    return text


def _clean(value):
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, dict):
        return {key: _clean(item) for key, item in value.items()}
    text = str(value)
    cleaned = redact(text)
    return value if cleaned == text else cleaned    # an object stays as it is unless its text holds a secret


def _factory(*args, **kwargs):
    record = _plain_factory(*args, **kwargs)
    record.msg = _clean(record.msg)
    if isinstance(record.args, tuple):
        record.args = tuple(_clean(arg) for arg in record.args)
    elif record.args:
        record.args = _clean(record.args)
    if record.exc_info and record.exc_info[0]:
        # Formatters reuse exc_text, so the traceback is cleaned once for all of them
        record.exc_text = redact("".join(traceback.format_exception(*record.exc_info)).rstrip("\n"))
    return record


def install() -> None:
    logging.setLogRecordFactory(_factory)
