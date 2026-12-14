from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select

from . import models as m
from .db import get_db
from .security import audit_hash, public, require

router = APIRouter(prefix="/api/v1", tags=["PH6 Governance and audit"])


@router.get("/admin/overview")
def overview(actor=Depends(require("ADMIN")), db=Depends(get_db, scope="function")):
    return {
        "counts": {
            table.__tablename__: db.scalar(select(func.count()).select_from(table))
            for table in (
                m.Users,
                m.Classes,
                m.AcademicYears,
                m.Semesters,
                m.Roles,
                m.ExternalIntegrations,
            )
        },
        "academic_years": [
            public(row)
            for row in db.scalars(
                select(m.AcademicYears)
                .order_by(m.AcademicYears.start_date.desc())
                .limit(20)
            )
        ],
        "roles": [
            public(row) for row in db.scalars(select(m.Roles).order_by(m.Roles.code))
        ],
    }


@router.get("/admin/audit-logs")
@router.get("/admin/worm-logs")
def logs(
    before_id: int | None = Query(None, gt=0),
    limit: int = Query(50, ge=1, le=100),
    actor=Depends(require("ADMIN", "BOARD", acr="S3")),
    db=Depends(get_db, scope="function"),
):
    query = select(m.AuditLogs).order_by(m.AuditLogs.id.desc()).limit(limit)
    if before_id:
        query = query.where(m.AuditLogs.id < before_id)
    rows = list(db.scalars(query))
    items = [
        public(row)
        | {"before_state": row.before_state_json, "after_state": row.after_state_json}
        for row in rows
    ]
    return {
        "items": items,
        "next_before_id": rows[-1].id if len(rows) == limit else None,
    }


@router.get("/admin/audit-logs/verify")
def verify_logs(
    actor=Depends(require("ADMIN", "BOARD", acr="S3")),
    db=Depends(get_db, scope="function"),
):
    previous = "0" * 64
    count = 0
    for row in db.scalars(
        select(m.AuditLogs).order_by(m.AuditLogs.id).execution_options(yield_per=500)
    ):
        if (
            row.id != count + 1
            or row.prev_hmac_hash != previous
            or audit_hash(row) != row.entry_hmac_hash
        ):
            return {"valid": False, "failed_id": row.id, "verified_entries": count}
        previous = row.entry_hmac_hash
        count += 1
    return {"valid": True, "verified_entries": count, "head": previous}
