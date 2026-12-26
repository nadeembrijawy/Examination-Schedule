from fastapi import APIRouter, Depends, Query

from app.db import db
from app.routers.auth.auth_router import require_admin
from app.routers.courses import courses_service as service
from app.routers.courses.courses_schema import CourseIn, CoursePatch, Spec
from app.routers.periods import periods_service

router = APIRouter(tags=["courses"])
admin = APIRouter(prefix="/api/admin/courses", tags=["courses"], dependencies=[Depends(require_admin)])


@router.get("/api/courses")
def student_courses(year: int = Query(ge=1, le=5), specialization: Spec | None = None):
    with db() as conn:
        return service.for_student(conn, year, specialization, periods_service.current(conn)["semester"])


@admin.get("")
def list_courses():
    with db() as conn:
        return service.all_courses(conn)


@admin.post("", status_code=201)
def add_course(body: CourseIn):
    with db() as conn:
        return service.add(conn, **body.model_dump())


@admin.patch("/{course_id}")
def edit_course(course_id: int, body: CoursePatch):
    with db() as conn:
        return service.edit(conn, course_id, body.name, body.is_active)
