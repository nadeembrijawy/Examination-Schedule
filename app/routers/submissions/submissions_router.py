from fastapi import APIRouter, Depends, Request

from app.db import db
from app.routers.auth.auth_router import require_admin
from app.routers.submissions import submissions_service as service
from app.routers.submissions.submissions_guard import source_of
from app.routers.submissions.submissions_schema import BulkDelete, StudentNumber, SubmissionIn
from app.security import client_ip, hit

SUBMIT_LIMIT, SUBMIT_WINDOW = 3000, 600  # شركات الموبايل تُخرج طلاباً كثيرين من عنوان واحد

router = APIRouter(tags=["submissions"])
admin = APIRouter(prefix="/api/admin/submissions", tags=["submissions"], dependencies=[Depends(require_admin)])


@router.post("/api/submissions/check")
def check(body: StudentNumber, request: Request):
    with db() as conn:
        hit(conn, "check", client_ip(request), SUBMIT_LIMIT, SUBMIT_WINDOW, "عدد كبير من المحاولات من الشبكة نفسها. يرجى المحاولة بعد عشر دقائق.")
    with db() as conn:
        return service.check(conn, body)


@router.post("/api/submissions", status_code=201)
def submit(body: SubmissionIn, request: Request):
    with db() as conn:
        hit(conn, "submit", client_ip(request), SUBMIT_LIMIT, SUBMIT_WINDOW, "عدد كبير من المحاولات من الشبكة نفسها. يرجى المحاولة بعد عشر دقائق.")
    with db() as conn:
        return service.create(conn, body, source_of(request))


@admin.get("")
def list_submissions():
    with db() as conn:
        return service.list_current(conn)


@admin.delete("/{submission_id}", status_code=204)
def delete_submission(submission_id: int):
    with db() as conn:
        service.delete(conn, submission_id)


@admin.post("/delete")
def delete_many(body: BulkDelete):
    with db() as conn:
        return {"deleted": service.delete_many(conn, body.ids)}
