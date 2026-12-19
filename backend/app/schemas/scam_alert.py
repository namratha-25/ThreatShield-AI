from typing import Annotated, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, StringConstraints, Field

Line = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class AlertText(BaseModel):
    """An alert in one language."""
    model_config = ConfigDict(extra="forbid")

    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=120, pattern=r"^[^\r\n]+$")]
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=10, max_length=2000)]
    red_flags: List[Line] = Field(min_length=1, max_length=8)
    actions: List[Line] = Field(min_length=1, max_length=8)


class AlertInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    en: AlertText
    te: AlertText
    hi: Optional[AlertText] = None    # readers see the English text if it is missing


class SubscriptionInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    language: Literal["en", "te", "hi"]
    email: Optional[Annotated[str, StringConstraints(
        strip_whitespace=True, max_length=254, pattern=r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$")]] = None
