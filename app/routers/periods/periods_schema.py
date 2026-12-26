from datetime import date

from pydantic import BaseModel, Field


class PeriodPatch(BaseModel):
    is_open: bool | None = None
    closes_at: date | None = None


class PeriodIn(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    semester: int = Field(ge=1, le=2)
