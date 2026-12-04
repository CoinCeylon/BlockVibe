"""Private AI transport adapter. Caller must enforce ownership and storage policy."""
import json
import math
import re
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from uuid import UUID

import httpx
from pydantic import ValidationError

from app.schemas.ai_extraction import AIExtractionResponse

MAX_PDF_BYTES = 20 * 1024 * 1024
MAX_RESPONSE_BYTES = 8 * 1024 * 1024  # Local defensive limit, not upstream contract.
MAX_ERROR_BYTES = 64 * 1024
MAX_RETRY_DELAY_SECONDS = 10.0
KNOWN_UPSTREAM_CODES = frozenset({
    "UNAUTHORIZED", "UPLOAD_TIMEOUT", "REQUEST_TOO_LARGE",
    "PDF_TOO_LARGE", "UNSUPPORTED_MEDIA_TYPE", "UNSUPPORTED_FILE_TYPE",
    "INVALID_FIELDS", "INVALID_UUID", "INTERNAL_ERROR",
    "SERVICE_NOT_CONFIGURED", "SERVICE_BUSY", "INVALID_CONTENT_LENGTH",
})
TOKEN_PATTERN = re.compile(r"[A-Za-z0-9_-]{32,256}")


class AIServiceError(Exception):
    """Safe error metadata only; never include raw PDF, token or response body."""
    def __init__(
        self,
        code: str,
        http_status: int | None = None,
        *,
        upstream_code: str | None = None,
        retry_after_seconds: float | None = None,
    ):
        self.code = code
        self.http_status = http_status
        self.upstream_code = upstream_code
        self.retry_after_seconds = retry_after_seconds
        super().__init__(code)


def _retry_after(value: str | None) -> float | None:
    """Return a nonnegative delay; reject invalid or excessive waits."""
    if value is None:
        return 2.0  # Documented SERVICE_BUSY default.
    value = value.strip()
    try:
        if re.fullmatch(r"[0-9]+", value):
            delay = float(int(value))
        else:
            target = parsedate_to_datetime(value)
            if target.tzinfo is None:
                return None
            delay = max(0.0, (target - datetime.now(timezone.utc)).total_seconds())
    except (ValueError, TypeError, OverflowError):
        return None
    if not math.isfinite(delay) or delay > MAX_RETRY_DELAY_SECONDS:
        return None  # Do not retry early if the server requests a longer wait.
    return delay


def _http_error(response: httpx.Response) -> AIServiceError:
    """Read bounded error JSON; retain only recognized, nonsecret metadata."""
    code = None
    media_type = response.headers.get("Content-Type", "")
    if media_type.split(";", 1)[0].strip().lower() == "application/json":
        body = bytearray()
        try:
            for chunk in response.iter_bytes(chunk_size=8192):
                if len(body) + len(chunk) > MAX_ERROR_BYTES:
                    break
                body.extend(chunk)
            else:
                data = json.loads(body)
                detail = data.get("detail") if isinstance(data, dict) else None
                candidate = detail.get("code") if isinstance(detail, dict) else None
                if isinstance(candidate, str) and candidate in KNOWN_UPSTREAM_CODES:
                    code = candidate
        except (ValueError, RecursionError, httpx.RequestError):
            pass  # Preserve HTTP status; never treat an unreadable body as busy.
    delay = None
    if response.status_code == 503 and code == "SERVICE_BUSY":
        delay = _retry_after(response.headers.get("Retry-After"))
    return AIServiceError(
        "AI_HTTP_ERROR", response.status_code,
        upstream_code=code, retry_after_seconds=delay,
    )


class AIClient:
    def __init__(
        self,
        base_url: str,
        token: str,
        timeout_seconds: float = 120.0,
        *,
        transport: httpx.BaseTransport | None = None,
        max_attempts: int = 3,
    ):
        url = httpx.URL(base_url)
        if (
            url.scheme not in {"http", "https"}
            or not url.host
            or url.userinfo
            or url.query
            or url.fragment
            or url.path not in {"", "/"}
        ):
            raise ValueError("Invalid AI service base URL.")
        if url.scheme == "http" and url.host not in {
            "127.0.0.1", "localhost", "::1"
        }:
            raise ValueError("Use HTTPS for nonlocal AI connections.")
        if not isinstance(token, str) or not TOKEN_PATTERN.fullmatch(token):
            raise ValueError("Invalid AI service token configuration.")
        if not math.isfinite(timeout_seconds) or timeout_seconds <= 0:
            raise ValueError("Invalid AI timeout.")
        if type(max_attempts) is not int or not 1 <= max_attempts <= 3:
            raise ValueError("AI max_attempts must be between 1 and 3.")
        self._max_attempts = max_attempts
        self._url = str(url).rstrip("/")
        self._token = token
        self._timeout = httpx.Timeout(timeout_seconds, connect=5.0)
        self._transport = transport

    def extract(
        self,
        *,
        pdf_bytes: bytes,
        quotation_id: UUID,
        tender_id: UUID,
    ) -> AIExtractionResponse:
        if type(pdf_bytes) is not bytes or not pdf_bytes:
            raise ValueError("PDF bytes required.")
        if len(pdf_bytes) > MAX_PDF_BYTES:
            raise ValueError("PDF exceeds 20 MiB.")
        if not pdf_bytes.startswith(b"%PDF-"):
            raise ValueError("Invalid PDF signature.")
        if not isinstance(quotation_id, UUID) or not isinstance(tender_id, UUID):
            raise ValueError("Backend UUID identifiers required.")

        with httpx.Client(
            timeout=self._timeout,
            follow_redirects=False,
            trust_env=False,
            transport=self._transport,
        ) as client:
            for attempt in range(1, self._max_attempts + 1):
                delay = None
                try:
                    with client.stream(
                        "POST",
                        self._url + "/api/v1/extract",
                        headers={"Authorization": f"Bearer {self._token}"},
                        data={
                            "quotation_id": str(quotation_id),
                            "tender_id": str(tender_id),
                        },
                        files={
                            "file": ("quotation.pdf", pdf_bytes, "application/pdf")
                        },
                    ) as response:
                        if response.status_code != 200:
                            raise _http_error(response)
                        media_type = response.headers.get("Content-Type", "")
                        if media_type.split(";", 1)[0].strip().lower() != "application/json":
                            raise AIServiceError("AI_INVALID_RESPONSE", 200)
                        body = bytearray()
                        for chunk in response.iter_bytes(chunk_size=8192):
                            if len(body) + len(chunk) > MAX_RESPONSE_BYTES:
                                raise AIServiceError("AI_RESPONSE_TOO_LARGE", 200)
                            body.extend(chunk)
                    break
                except (httpx.ConnectError, httpx.ConnectTimeout) as exc:
                    code = "AI_TIMEOUT" if isinstance(exc, httpx.ConnectTimeout) else "AI_NETWORK_ERROR"
                    error = AIServiceError(code)
                    delay = 0.5 * (2 ** (attempt - 1))
                except httpx.TimeoutException:
                    raise AIServiceError("AI_TIMEOUT") from None
                except httpx.RequestError:
                    raise AIServiceError("AI_NETWORK_ERROR") from None
                except AIServiceError as exc:
                    error = exc
                    if exc.http_status == 503 and exc.upstream_code == "SERVICE_BUSY":
                        delay = exc.retry_after_seconds
                if attempt == self._max_attempts or delay is None:
                    raise error from None
                time.sleep(delay)

        try:
            result = AIExtractionResponse.model_validate_json(bytes(body))
        except ValidationError:
            raise AIServiceError("AI_INVALID_RESPONSE", 200) from None
        if result.quotation_id != quotation_id or result.tender_id != tender_id:
            raise AIServiceError("AI_IDENTIFIER_MISMATCH", 200)
        return result
