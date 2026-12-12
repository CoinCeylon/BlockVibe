"""Internal FairTender HTTP API. Run one Uvicorn worker per container."""
from __future__ import annotations

import asyncio
import logging
import os
import re
from datetime import date, datetime, timedelta, timezone
from secrets import compare_digest
from typing import Callable
from uuid import UUID

from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.security import HTTPBearer
from python_multipart.exceptions import MultipartParseError
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile
from starlette.exceptions import HTTPException as StarletteHTTPException

from .pipeline import process_quotation
from .schemas import QuotationExtractionResponse

MAX_PDF_BYTES = 20 * 1024 * 1024
MAX_BODY_BYTES = MAX_PDF_BYTES + 64 * 1024
UPLOAD_TIMEOUT_SECONDS = 30
TOKEN_ENV = "FAIRTENDER_AI_TOKEN"
EXTRACT_PATH = "/api/v1/extract"
TOKEN_PATTERN = re.compile(r"[A-Za-z0-9_-]{32,256}\Z")
log = logging.getLogger("fairtender.api")
bearer = HTTPBearer(auto_error=False)


def sri_lanka_today() -> date:
    # Current Sri Lanka civil offset; no client-controlled date override.
    return datetime.now(timezone(timedelta(hours=5, minutes=30))).date()


def error(status: int, code: str, message: str, headers=None) -> JSONResponse:
    return JSONResponse({"detail": {"code": code, "message": message}},
                        status_code=status, headers=headers)


class ExtractionGuard:
    """Authenticate and cap actual body bytes before multipart parsing.

    One admitted extraction per worker, including upload, parsing and processing.
    No parallel PyMuPDF calls in the same process through this API.
    """
    def __init__(self, app, *, token: str | None, max_body: int):
        self.app = app
        self.token = token
        self.max_body = max_body
        self.active = False

    async def __call__(self, scope, receive, send):
        if (scope["type"] != "http" or scope.get("method") != "POST"
                or scope.get("path") != EXTRACT_PATH):
            return await self.app(scope, receive, send)

        async def reject(status, code, message, headers=None):
            await error(status, code, message, headers)(scope, receive, send)

        if not self.token:
            return await reject(503, "SERVICE_NOT_CONFIGURED", "AI service authentication is not configured.")
        headers = scope.get("headers", [])
        auth = [v for k, v in headers if k.lower() == b"authorization"]
        parts = auth[0].split() if len(auth) == 1 else []
        if (len(parts) != 2 or parts[0].lower() != b"bearer"
                or not compare_digest(parts[1], self.token.encode("ascii"))):
            return await reject(401, "UNAUTHORIZED", "Valid service authentication is required.",
                                {"WWW-Authenticate": "Bearer"})
        ct = [v for k, v in headers if k.lower() == b"content-type"]
        if len(ct) != 1 or ct[0].split(b";", 1)[0].strip().lower() != b"multipart/form-data":
            return await reject(415, "UNSUPPORTED_MEDIA_TYPE", "Use multipart/form-data.")
        lengths = [v for k, v in headers if k.lower() == b"content-length"]
        if lengths:
            if len(lengths) != 1 or not lengths[0].isdigit():
                return await reject(400, "INVALID_CONTENT_LENGTH", "Invalid Content-Length.")
            try:
                length = int(lengths[0])
            except ValueError:
                return await reject(400, "INVALID_CONTENT_LENGTH", "Invalid Content-Length.")
            if length > self.max_body:
                return await reject(413, "REQUEST_TOO_LARGE", "Multipart request exceeds the body limit.")
        # No await between checking and reserving the single slot.
        if self.active:
            return await reject(503, "SERVICE_BUSY", "An extraction is already in progress.", {"Retry-After": "2"})
        self.active = True
        try:
            buffer = bytearray()
            size = 0
            try:
                async with asyncio.timeout(UPLOAD_TIMEOUT_SECONDS):
                    while True:
                        msg = await receive()
                        if msg["type"] == "http.disconnect":
                            return
                        if msg["type"] != "http.request":
                            continue
                        chunk = msg.get("body", b"")
                        size += len(chunk)
                        if size > self.max_body:
                            return await reject(413, "REQUEST_TOO_LARGE", "Multipart request exceeds the body limit.")
                        buffer.extend(chunk)
                        if not msg.get("more_body", False):
                            break
            except TimeoutError:
                return await reject(408, "UPLOAD_TIMEOUT", "Upload did not complete within the time limit.")
            if lengths and size != length:
                return await reject(400, "INVALID_CONTENT_LENGTH", "Request size does not match Content-Length.")
            # Replay in bounded chunks, regardless of client chunk boundaries.
            position = 0
            done = False

            async def replay():
                nonlocal position, done
                if done:
                    return await receive()
                end = min(position + 64 * 1024, len(buffer))
                body = bytes(buffer[position:end])
                position = end
                done = position == len(buffer)
                if done:
                    buffer.clear()
                return {"type": "http.request", "body": body, "more_body": not done}

            scope["fairtender.guarded"] = True
            await self.app(scope, replay, send)
        finally:
            self.active = False


def create_app(*, token: str | None = None,
               date_provider: Callable[[], date] = sri_lanka_today,
               max_pdf_bytes: int = MAX_PDF_BYTES) -> FastAPI:
    """Factory supports fixed test dates and smaller test limits."""
    configured = os.environ.get(TOKEN_ENV, "") if token is None else token
    configured = configured if TOKEN_PATTERN.fullmatch(configured) else None
    if not 1 <= max_pdf_bytes <= MAX_PDF_BYTES:
        raise ValueError("Invalid PDF limit")
    app = FastAPI(title="FairTender AI", version="1.0.0", redirect_slashes=False,
                  description="Internal quotation extraction and validation service. No procurement authorization.")
    app.add_middleware(ExtractionGuard, token=configured, max_body=max_pdf_bytes + 64 * 1024)

    @app.get("/health", tags=["service"])
    async def health():
        # Configuration/liveness only; does not invoke OCR or guarantee readiness of every dependency.
        body = {"status": "ok" if configured else "not_ready", "service": "fairtender-ai", "schema_version": "1.0"}
        return JSONResponse(body, status_code=200 if configured else 503)

    @app.post(EXTRACT_PATH, response_model=QuotationExtractionResponse,
              tags=["quotations"], dependencies=[Depends(bearer)],
              responses={s: {"description": text} for s, text in {
                  400: "Invalid multipart or PDF signature", 401: "Unauthorized",
                  408: "Upload timeout", 413: "Upload too large", 415: "Unsupported media type",
                  422: "Invalid fields", 500: "Unexpected processing failure", 503: "Unavailable or busy"}.items()},
              openapi_extra={"requestBody": {"required": True, "content": {
                  "multipart/form-data": {"schema": {"type": "object", "required": ["file", "quotation_id", "tender_id"],
                      "properties": {"file": {"type": "string", "format": "binary"},
                          "quotation_id": {"type": "string", "format": "uuid"},
                          "tender_id": {"type": "string", "format": "uuid"}}}}}}})
    async def extract(request: Request):
        if not request.scope.get("fairtender.guarded"):
            return error(503, "SERVICE_NOT_CONFIGURED", "Request guard was not applied.")
        try:
            async with request.form(max_files=1, max_fields=2, max_part_size=4096) as form:
                keys = [key for key, _ in form.multi_items()]
                if sorted(keys) != ["file", "quotation_id", "tender_id"]:
                    return error(422, "INVALID_FIELDS", "Exactly file, quotation_id and tender_id are required.")
                file, q, t = form["file"], form["quotation_id"], form["tender_id"]
                if not isinstance(file, UploadFile) or not isinstance(q, str) or not isinstance(t, str):
                    return error(422, "INVALID_FIELDS", "Supply a PDF file and two UUID strings.")
                try:
                    quotation_id, tender_id = UUID(q), UUID(t)
                except ValueError:
                    return error(422, "INVALID_UUID", "quotation_id and tender_id must be valid UUIDs.")
                if (file.content_type or "").split(";", 1)[0].strip().lower() != "application/pdf":
                    return error(415, "UNSUPPORTED_FILE_TYPE", "The file part must have media type application/pdf.")
                data = await file.read(max_pdf_bytes + 1)
                if len(data) > max_pdf_bytes:
                    return error(413, "PDF_TOO_LARGE", "PDF exceeds the configured file limit.")
                if not data.startswith(b"%PDF-"):
                    return error(400, "INVALID_PDF_SIGNATURE", "File must begin with a PDF signature.")
        except (StarletteHTTPException, MultipartParseError, ValueError):
            return error(400, "INVALID_MULTIPART", "Multipart request could not be parsed.")
        # Offload blocking OCR/PDF processing. The guard keeps one job active per worker.
        try:
            return await run_in_threadpool(process_quotation, data, quotation_id, tender_id,
                                           as_of=date_provider())
        except Exception as exc:
            # Do not include exception strings, supplier data, UUIDs, paths or tokens in logs/response.
            log.error("Unexpected pipeline failure: %s", type(exc).__name__)
            return error(500, "INTERNAL_ERROR", "Quotation processing failed unexpectedly.")

    return app


app = create_app()
