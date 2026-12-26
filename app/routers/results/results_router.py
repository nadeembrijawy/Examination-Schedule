from typing import Literal

from fastapi import APIRouter, Depends, Query, Response

from app.db import db
from app.routers.auth.auth_router import require_admin
from app.routers.courses.courses_schema import Spec
from app.routers.results import results_service as service
from app.routers.results.results_schema import Results

router = APIRouter(prefix="/api/admin", tags=["results"], dependencies=[Depends(require_admin)])


@router.get("/results", response_model=Results)
def results(year: int = Query(ge=1, le=5), specialization: Spec | Literal["common"] | None = None,
            kind: Literal["all", "new", "carried"] = "all"):
    with db() as conn:
        return service.results(conn, year, specialization, kind)


@router.get("/notes")
def notes() -> list[str]:
    with db() as conn:
        return service.notes(conn)


@router.get("/export")
def export(file: Literal["statistics", "students"] = "statistics"):
    build = service.statistics_csv if file == "statistics" else service.students_csv
    with db() as conn:
        content = build(conn)
    return Response(content, media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{file}.csv"'})
