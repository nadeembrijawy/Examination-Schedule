from pydantic import BaseModel, Field, field_validator

from app.routers.courses.courses_schema import Spec
from app.security import clean

ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")


class StudentNumber(BaseModel):
    university_number: str = Field(max_length=20)
    client_key: str = Field(min_length=8, max_length=64)

    @field_validator("university_number")
    @classmethod
    def digits_only(cls, value):
        value = value.strip().translate(ARABIC_DIGITS)
        if not (value.isascii() and value.isdigit()):
            raise ValueError("يجب أن يتكون الرقم الجامعي من أرقام فقط")
        return value

    @field_validator("client_key")
    @classmethod
    def clean_key(cls, value):
        return clean(value)


class SubmissionIn(StudentNumber):
    full_name: str = Field(max_length=120)
    year: int = Field(ge=1, le=5)
    specialization: Spec | None = None
    course_ids: list[int] = Field(min_length=1, max_length=100)  # بالترتيب: الأولى هي الأصعب
    notes: str = Field(default="", max_length=500)
    token: str = Field(default="", max_length=80)
    extra: str = Field(default="", max_length=200)  # خانة مخفية لا يراها الطالب

    @field_validator("full_name")
    @classmethod
    def three_words(cls, value):
        words = clean(value).split()
        if len(words) < 3:
            raise ValueError("يرجى إدخال الاسم الثلاثي")
        return " ".join(words)

    @field_validator("notes")
    @classmethod
    def no_control_chars(cls, value):
        return clean(value)


class BulkDelete(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=5000)
