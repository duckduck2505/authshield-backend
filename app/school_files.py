from functools import lru_cache
from pathlib import Path
from urllib.parse import quote
from uuid import uuid4

import boto3
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response
from . import models as m
from .config import settings
from .db import get_db
from .security import audit, digest, get_record, public, require

router = APIRouter(prefix="/api/v1", tags=["PH5 School files"])
MAX_FILE_BYTES = 10 * 1024 * 1024
FILE_TYPES = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".txt": "text/plain",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
}


def school_access(
    actor=Depends(require("BOARD", "TEACHER", "STUDENT", "ADMIN", acr="S1")),
):
    if actor.scope != "STUDENT" and actor.session.current_acr == "S1":
        raise HTTPException(403, "STEP_UP_REQUIRED:S2")
    return actor


@lru_cache
def s3_client():
    config = settings()
    return boto3.client(
        "s3",
        endpoint_url=config.s3_endpoint,
        aws_access_key_id=config.s3_access_key.get_secret_value(),
        aws_secret_access_key=config.s3_secret_key.get_secret_value(),
        region_name="us-east-1",
    )


def local_path(key):
    root = Path(settings().storage_path).resolve()
    path = (root / key).resolve()
    if not path.is_relative_to(root):
        raise HTTPException(503, "Invalid object storage key")
    return path


def write_object(key, data, media_type):
    if settings().s3_endpoint:
        s3_client().put_object(
            Bucket=settings().s3_bucket, Key=key, Body=data, ContentType=media_type
        )
    else:
        path = local_path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("xb") as target:
            target.write(data)


def delete_object(key):
    if settings().s3_endpoint:
        s3_client().delete_object(Bucket=settings().s3_bucket, Key=key)
    else:
        local_path(key).unlink(missing_ok=True)


def read_object(record):
    try:
        if settings().s3_endpoint:
            obj = s3_client().get_object(
                Bucket=settings().s3_bucket, Key=record.object_key
            )
            with obj["Body"] as body:
                data = body.read(MAX_FILE_BYTES + 1)
        else:
            with local_path(record.object_key).open("rb") as file:
                data = file.read(MAX_FILE_BYTES + 1)
    except (BotoCoreError, ClientError, OSError) as exc:
        raise HTTPException(503, "File storage unavailable") from exc
    if len(data) != record.size or digest(data) != record.sha256:
        raise HTTPException(503, "File integrity verification failed")
    return data


def owned_file(db, actor, identity):
    item = get_record(db, m.StoredFile, identity)
    if item.owner_user_id != actor.user.id:
        raise HTTPException(404, "File not found")
    return item


@router.post("/files", status_code=201)
def upload_file(
    file: UploadFile = File(...),
    actor=Depends(school_access),
    db=Depends(get_db, scope="function"),
):
    filename = (file.filename or "").replace("\\", "/").split("/")[-1].strip()
    extension = Path(filename).suffix.lower()
    if (
        extension not in FILE_TYPES
        or len(filename) > 255
        or any(ord(x) < 32 for x in filename)
    ):
        raise HTTPException(415, "Unsupported file type or invalid filename")
    data = file.file.read(MAX_FILE_BYTES + 1)
    if not data:
        raise HTTPException(422, "File is empty")
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(413, "File exceeds 10 MiB")
    mime_type = FILE_TYPES[extension]
    object_key = f"{uuid4().hex}{extension}"
    try:
        write_object(object_key, data, mime_type)
    except (BotoCoreError, ClientError, OSError) as exc:
        raise HTTPException(503, "File storage unavailable") from exc
    try:
        item = m.StoredFile(
            owner_user_id=actor.user.id,
            object_key=object_key,
            filename=filename,
            mime_type=mime_type,
            sha256=digest(data),
            size=len(data),
        )
        db.add(item)
        db.flush()
        audit(db, actor, "UPLOAD", "stored_files", item.id, {"sha256": item.sha256})
        db.commit()
    except Exception:
        try:
            delete_object(object_key)
        except (BotoCoreError, ClientError, OSError):
            pass
        raise
    return public(item, exclude=("object_key", "owner_user_id"))


def download_response(record):
    return Response(
        read_object(record),
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{quote(record.filename, safe='')}",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@router.get("/files/{file_id}")
def download_own_file(
    file_id: str, actor=Depends(school_access), db=Depends(get_db, scope="function")
):
    return download_response(owned_file(db, actor, file_id))
