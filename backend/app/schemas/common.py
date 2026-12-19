"""Field types shared by the request models, so every text, list and free-form object has a limit."""
import json
from datetime import datetime
from typing import Annotated, Any, Dict, List, Literal, Optional

from pydantic import AfterValidator, BeforeValidator, Field, StringConstraints

MAX_OBJECT = 300_000     # characters of a free-form object, as JSON


def _not_blank(value: str) -> str:
    if not value.strip():
        raise ValueError("must not be blank")
    return value


def _is_date(value: str) -> str:
    datetime.fromisoformat(value.replace("Z", "+00:00"))   # raises ValueError for anything else
    return value


def _is_plain_json(value):
    """Refuses what could be stored but not sent back: NaN, broken unicode, and very large objects."""
    if len(json.dumps(value, allow_nan=False, ensure_ascii=False).encode("utf-8")) > MAX_OBJECT:
        raise ValueError("is too large")
    return value


def _empty_is_none(value):
    return None if isinstance(value, str) and not value.strip() else value


Id = Annotated[str, Field(max_length=100)]
Short = Annotated[str, Field(max_length=300)]
Title = Annotated[str, Field(max_length=300), AfterValidator(_not_blank)]
Text = Annotated[str, Field(max_length=20_000)]
RequiredText = Annotated[str, Field(max_length=20_000), AfterValidator(_not_blank)]
Logs = Annotated[str, Field(max_length=500_000), AfterValidator(_not_blank)]
Code = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9 _./&()-]{1,60}$")]    # a category or an action name
Severity = Literal["low", "medium", "high", "critical"]
JsonObject = Annotated[Dict[str, Any], AfterValidator(_is_plain_json)]
JsonObjects = Annotated[List[JsonObject], Field(max_length=200)]
Lines = Annotated[List[Text], Field(max_length=200)]
OptionalDate = Annotated[Optional[Annotated[str, Field(max_length=40), AfterValidator(_is_date)]], BeforeValidator(_empty_is_none)]
OptionalEmail = Annotated[Optional[Annotated[str, StringConstraints(
    strip_whitespace=True, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]], BeforeValidator(_empty_is_none)]
OptionalPhone = Annotated[Optional[Annotated[str, StringConstraints(
    strip_whitespace=True, pattern=r"^\+?[0-9][0-9 ()-]{6,18}$")]], BeforeValidator(_empty_is_none)]
