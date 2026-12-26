from fastapi import APIRouter, Depends

from app.db import db
from app.routers.auth.auth_router import require_admin
from app.routers.periods import periods_service as service
from app.routers.periods.periods_schema import PeriodIn, PeriodPatch
from app.security import clean

router = APIRouter(tags=["periods"])
admin = APIRouter(prefix="/api/admin/periods", tags=["periods"], dependencies=[Depends(require_admin)])


@router.get("/api/survey/current")
def survey_current():
    with db() as conn:
        return service.current(conn)


@admin.patch("")
def patch_period(body: PeriodPatch):
    with db() as conn:
        return service.update(conn, body.model_dump(exclude_unset=True))


@admin.post("", status_code=201)
def new_period(body: PeriodIn):
    with db() as conn:
        return service.create(conn, clean(body.title), body.semester)
