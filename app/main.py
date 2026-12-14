from http import HTTPStatus
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import DataError, IntegrityError, OperationalError
from starlette.exceptions import HTTPException

from . import academics, auth, grading, governance, ai, school
from .config import settings
from .db import STORE_ENGINES, engine

app = FastAPI(title="AuthShield LMS", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in settings().cors_origins.split(",")
        if origin.strip()
    ],
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Workspace-Context"],
    expose_headers=["X-Request-ID", "Content-Disposition"],
)

for module in (auth, academics, grading, school, governance, ai):
    app.include_router(module.router)


@app.middleware("http")
async def response_headers(request: Request, call_next):
    request.state.trace_id = str(uuid4())
    response = await call_next(request)
    response.headers["X-Request-ID"] = request.state.trace_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


def problem(request, status, detail, code, headers=None, errors=None):
    data = {
        "type": "about:blank",
        "title": HTTPStatus(status).phrase,
        "status": status,
        "detail": detail,
        "error_code": code,
        "traceId": request.state.trace_id,
    }
    if errors:
        data["errors"] = errors
    return JSONResponse(
        data, status_code=status, media_type="application/problem+json", headers=headers
    )


@app.exception_handler(HTTPException)
async def http_error(request, error):
    detail = error.detail if isinstance(error.detail, str) else "Request failed"
    code = detail if detail.isupper() else HTTPStatus(error.status_code).name
    if detail.startswith("STEP_UP_REQUIRED:"):
        code = "STEP_UP_" + detail.split(":", 1)[1] + "_REQUIRED"
    return problem(request, error.status_code, detail, code, error.headers)


@app.exception_handler(RequestValidationError)
async def validation_error(request, error):
    return problem(
        request,
        422,
        "Invalid request fields",
        "VALIDATION_ERROR",
        errors=[
            {"loc": list(item["loc"]), "msg": item["msg"], "type": item["type"]}
            for item in error.errors()
        ],
    )


@app.exception_handler(IntegrityError)
async def conflict(request, _):
    return problem(
        request,
        409,
        "Record conflicts with an existing record or required relationship",
        "DB_CONFLICT",
    )


@app.exception_handler(OperationalError)
async def database_unavailable(request, _):
    return problem(request, 503, "Database operation unavailable", "DB_UNAVAILABLE")


@app.exception_handler(DataError)
async def invalid_database_value(request, _):
    return problem(request, 422, "Invalid record ID or value", "VALIDATION_ERROR")


@app.get("/api/health", tags=["System"])
def health():
    checks = {
        "auth_db": "roles",
        "school_db": "academic_years",
        "worm_audit_db": "audit_logs",
    }
    if STORE_ENGINES:
        for name, store_engine in STORE_ENGINES.items():
            with store_engine.connect() as conn:
                conn.execute(text(f"SELECT 1 FROM {checks[name]} LIMIT 1"))
    else:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1 FROM roles LIMIT 1"))
    return {
        "status": "ok",
        "service": "authshield",
        "ai_provider": settings().ai_provider,
        "databases": list(STORE_ENGINES) or ["single"],
    }
