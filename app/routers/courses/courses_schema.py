from typing import Literal

from pydantic import BaseModel, Field

Spec = Literal["برمجيات", "ذكاء", "شبكات"]


class CourseIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    year: int = Field(ge=1, le=5)
    semester: int = Field(ge=1, le=2)
    specialization: Spec | None = None
    curriculum: Literal["old", "new"] = "new"


class CoursePatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    is_active: bool | None = None
