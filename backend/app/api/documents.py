"""Supplier quotation document endpoints and request size protection."""

import re
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Response,
    UploadFile,
)

from pydantic import AwareDatetime
from sqlalchemy.orm import Session
from starlette.responses import JSONResponse

from app.core.authorization import (
    OrganizationContext,
    require_supplier,
)

from app.core.database import get_db

from app.schemas.document import (
    QuotationDocumentResponse,
    QuotationDocumentUploadResponse,
)

from app.services.document_service import (
    upload_quotation_document,
    list_quotation_documents,
    storage_http_error,
)

from app.services.document_storage import (
    MAX_PDF_BYTES,
    DocumentStorageError,
    PrivatePDFStorage,
)


MAX_UPLOAD_REQUEST_BYTES = MAX_PDF_BYTES + 64 * 1024

DOCUMENT_ROUTE = re.compile(
    r"/api/v1/quotations/[^/]+/documents/?"
)


class DocumentUploadLimitMiddleware:

    def __init__(
        self,
        app,
        max_body_bytes=MAX_UPLOAD_REQUEST_BYTES,
    ):
        self.app = app
        self.max_body_bytes = max_body_bytes

    async def __call__(self, scope, receive, send):

        if (
            scope["type"] != "http"
            or not DOCUMENT_ROUTE.fullmatch(
                scope.get("path", "")
            )
        ):
            await self.app(scope, receive, send)
            return

        async def private_send(message):

            if message["type"] == "http.response.start":

                headers = [
                    (key, value)
                    for key, value in message.get("headers", [])
                    if key.lower() != b"cache-control"
                ]

                headers.append(
                    (b"cache-control", b"no-store")
                )

                message = {
                    **message,
                    "headers": headers,
                }

            await send(message)

        if scope["method"] != "POST":
            await self.app(scope, receive, private_send)
            return

        async def reject(status, detail):

            response = JSONResponse(
                status_code=status,
                content={"detail": detail},
            )

            await response(scope, receive, private_send)

        lengths = [
            value
            for key, value in scope.get("headers", [])
            if key.lower() == b"content-length"
        ]

        if lengths:

            if (
                len(lengths) != 1
                or not lengths[0].isdigit()
                or len(lengths[0]) > 20
            ):
                await reject(
                    400,
                    "Invalid Content-Length.",
                )
                return

            if int(lengths[0]) > self.max_body_bytes:
                await reject(
                    413,
                    "Upload request exceeds size limit.",
                )
                return

        # Enforce actual received size even when
        # Content-Length is absent or inaccurate.

        body = bytearray()

        while True:

            message = await receive()

            if message["type"] == "http.disconnect":
                return

            chunk = message.get("body", b"")

            if len(body) + len(chunk) > self.max_body_bytes:
                await reject(
                    413,
                    "Upload request exceeds size limit.",
                )
                return

            body.extend(chunk)

            if not message.get("more_body", False):
                break

        # Replay the bounded request to FastAPI.

        payload = bytes(body)
        del body

        delivered = False

        async def replay():

            nonlocal delivered

            if not delivered:

                delivered = True

                return {
                    "type": "http.request",
                    "body": payload,
                    "more_body": False,
                }

            return await receive()

        await self.app(scope, replay, private_send)


router = APIRouter(
    prefix="/api/v1/quotations",
    tags=["Quotation Documents"],
)


@router.post(
    "/{quotation_id}/documents",
    response_model=QuotationDocumentUploadResponse,
    status_code=201,
)
def upload_document_endpoint(
    quotation_id: UUID,
    response: Response,

    file: UploadFile = File(...),

    expected_updated_at: AwareDatetime = Form(...),

    context: OrganizationContext = Depends(
        require_supplier
    ),

    db: Session = Depends(get_db),
):

    response.headers["Cache-Control"] = "no-store"

    # Read only up to the maximum permitted size
    # plus one byte to detect oversized files.

    pdf_bytes = file.file.read(
        MAX_PDF_BYTES + 1
    )

    if len(pdf_bytes) > MAX_PDF_BYTES:

        raise HTTPException(
            413,
            "PDF exceeds the 20 MiB limit.",
        )

    try:

        storage = PrivatePDFStorage.from_env()

    except DocumentStorageError as exc:

        raise storage_http_error(exc) from None

    return upload_quotation_document(
        db=db,
        context=context,
        quotation_id=quotation_id,
        expected_updated_at=expected_updated_at,

        filename=file.filename or "",

        content_type=file.content_type or "",

        pdf_bytes=pdf_bytes,

        storage=storage,
    )


@router.get(
    "/{quotation_id}/documents",
    response_model=list[QuotationDocumentResponse],
)
def list_documents_endpoint(
    quotation_id: UUID,
    response: Response,

    context: OrganizationContext = Depends(
        require_supplier
    ),

    db: Session = Depends(get_db),
):

    response.headers["Cache-Control"] = "no-store"

    return list_quotation_documents(
        db=db,
        context=context,
        quotation_id=quotation_id,
    )
