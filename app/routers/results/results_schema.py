from pydantic import BaseModel


class CourseResult(BaseModel):
    id: int
    name: str
    semester: str
    specs: list[str]
    index: int | None
    chosen: int
    small_sample: bool


class Results(BaseModel):
    total: int
    by_year: dict[int, int]
    courses: list[CourseResult]
    hardest: CourseResult | None
    easiest: CourseResult | None
    notes_count: int
