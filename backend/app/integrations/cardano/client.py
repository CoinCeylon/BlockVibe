import httpx

from pydantic import ValidationError

from .config import CardanoConfig

from .schemas import (
    AnchorKind,
    AnchorReceipt,
    AnchorRequest,
    AnchorVerificationRequest,
    CardanoHealth,
)

from .exceptions import (
    CardanoAuthenticationError,
    CardanoBusyError,
    CardanoConflictError,
    CardanoReconciliationRequiredError,
    CardanoResponseValidationError,
    CardanoTransportError,
    CardanoUncertainOutcomeError,
    CardanoValidationError,
)


class CardanoClient:

    def __init__(
        self,
        config: CardanoConfig,
        *,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:

        self._config = config

        self._http = httpx.AsyncClient(
            base_url=config.base_url,
            transport=transport,
            trust_env=False,
            follow_redirects=False,
            timeout=self._timeout(
                config.read_timeout
            ),
            headers={
                "Accept": "application/json",
            },
        )

    def _timeout(
        self,
        read_timeout: float,
    ) -> httpx.Timeout:

        return httpx.Timeout(
            connect=self._config.connect_timeout,
            read=read_timeout,
            write=self._config.connect_timeout,
            pool=self._config.connect_timeout,
        )

    async def aclose(self) -> None:

        await self._http.aclose()

    async def __aenter__(self) -> "CardanoClient":

        return self

    async def __aexit__(
        self,
        exc_type,
        exc,
        traceback,
    ) -> None:

        await self.aclose()

    @staticmethod
    def _response_error(
        operation: str,
        *,
        mutation: bool,
        message: str,
        http_status: int | None = None,
    ):

        error_type = (
            CardanoUncertainOutcomeError
            if mutation
            else CardanoResponseValidationError
        )

        return error_type(
            message,
            code="INVALID_RESPONSE",
            outcome=(
                "UNCERTAIN"
                if mutation
                else "READ_FAILED"
            ),
            operation=operation,
            http_status=http_status,
        )

    @staticmethod
    def _classify_http_error(
        response: httpx.Response,
        operation: str,
        *,
        mutation: bool,
    ):

        status = response.status_code

        try:
            body = response.json()
        except ValueError:
            body = None

        code = (
            body.get("error")
            if isinstance(body, dict)
            else None
        )

        rejected_outcome = (
            "NOT_SUBMITTED"
            if mutation
            else "READ_FAILED"
        )

        # Authentication happens before execution.

        if status == 401 and code == "UNAUTHORIZED":

            return CardanoAuthenticationError(
                "Cardano service authentication failed",
                code="UNAUTHORIZED",
                outcome=rejected_outcome,
                operation=operation,
                http_status=status,
            )

        # The busy guard rejects the current request
        # before any new operation is executed.

        if status == 409 and code == "SERVICE_BUSY":

            return CardanoBusyError(
                "Cardano service is busy",
                code="SERVICE_BUSY",
                outcome=rejected_outcome,
                operation=operation,
                http_status=status,
            )

        # Known pre-execution request validation errors.

        if (
            status == 400
            and code in (
                "INVALID_COMMITMENT",
                "INVALID_JSON",
                "INVALID_BODY",
            )
        ):

            return CardanoValidationError(
                "Cardano request rejected",
                code=code,
                outcome=rejected_outcome,
                operation=operation,
                http_status=status,
            )

        if status == 413 and code == "BODY_TOO_LARGE":

            return CardanoValidationError(
                "Cardano request body is too large",
                code=code,
                outcome=rejected_outcome,
                operation=operation,
                http_status=status,
            )

        # An existing operation may already have
        # produced an on-chain transaction.

        if (
            status == 409
            and code == "RECONCILIATION_REQUIRED"
        ):

            return CardanoReconciliationRequiredError(
                "Existing Cardano operation needs reconciliation",
                code=code,
                outcome=(
                    "UNCERTAIN"
                    if mutation
                    else "READ_FAILED"
                ),
                operation=operation,
                http_status=status,
            )

        if status == 409 and code == "OPERATION_CONFLICT":

            return CardanoConflictError(
                "Existing Cardano operation conflicts",
                code=code,
                outcome=(
                    "UNCERTAIN"
                    if mutation
                    else "READ_FAILED"
                ),
                operation=operation,
                http_status=status,
            )

        # Unknown or ambiguous submission errors
        # must never become definitive failures.

        known_codes = (
            "BLOCKFROST_HTTP_ERROR",
            "REQUEST_FAILED",
            "SUBMISSION_UNKNOWN",
        )

        safe_code = (
            code
            if code in known_codes
            else "UNEXPECTED_HTTP_ERROR"
        )

        error_type = (
            CardanoUncertainOutcomeError
            if mutation
            else CardanoTransportError
        )

        return error_type(
            "Cardano request did not complete successfully",
            code=safe_code,
            outcome=(
                "UNCERTAIN"
                if mutation
                else "READ_FAILED"
            ),
            operation=operation,
            http_status=status,
        )

    async def _request(
        self,
        method: str,
        path: str,
        *,
        operation: str,
        response_model,
        payload: dict | None = None,
        authenticated: bool = True,
        mutation: bool = False,
    ):

        headers = {}

        if authenticated:

            headers["Authorization"] = (
                "Bearer " + self._config.api_token
            )

        timeout = self._timeout(
            self._config.submission_timeout
            if mutation
            else self._config.read_timeout
        )

        try:

            response = await self._http.request(
                method,
                path,
                json=payload,
                headers=headers,
                timeout=timeout,
            )

        except httpx.RequestError as exc:

            code = (
                "TIMEOUT"
                if isinstance(
                    exc,
                    httpx.TimeoutException,
                )
                else "TRANSPORT_ERROR"
            )

            error_type = (
                CardanoUncertainOutcomeError
                if mutation
                else CardanoTransportError
            )

            raise error_type(
                "Cardano service communication failed",
                code=code,
                outcome=(
                    "UNCERTAIN"
                    if mutation
                    else "READ_FAILED"
                ),
                operation=operation,
            ) from None

        if response.status_code != 200:

            raise self._classify_http_error(
                response,
                operation,
                mutation=mutation,
            )

        try:

            return response_model.model_validate(
                response.json()
            )

        except (ValueError, ValidationError):

            raise self._response_error(
                operation,
                mutation=mutation,
                message="Invalid Cardano response schema",
                http_status=response.status_code,
            ) from None

    async def health(self) -> CardanoHealth:

        return await self._request(
            "GET",
            "/health",
            operation="health",
            response_model=CardanoHealth,
            authenticated=False,
        )

    async def create_anchor(
        self,
        kind: AnchorKind,
        digest: str,
    ) -> AnchorReceipt:

        operation = "create_anchor"

        try:

            request = AnchorRequest(
                kind=kind,
                digest=digest,
            )

        except ValidationError:

            raise CardanoValidationError(
                "Invalid anchor request",
                code="INVALID_COMMITMENT",
                outcome="NOT_SUBMITTED",
                operation=operation,
            ) from None

        receipt = await self._request(
            "POST",
            "/v1/anchors",
            operation=operation,
            response_model=AnchorReceipt,
            payload=request.model_dump(),
            mutation=True,
        )

        if (
            receipt.kind != request.kind
            or receipt.commitment != request.digest
        ):

            raise self._response_error(
                operation,
                mutation=True,
                message="Anchor receipt does not match request",
                http_status=200,
            )

        return receipt

    async def verify_anchor(
        self,
        tx_hash: str,
        kind: AnchorKind,
        digest: str,
    ) -> AnchorReceipt:

        operation = "verify_anchor"

        try:

            request = AnchorVerificationRequest(
                tx_hash=tx_hash,
                kind=kind,
                digest=digest,
            )

        except ValidationError:

            raise CardanoValidationError(
                "Invalid anchor verification request",
                code="INVALID_VERIFICATION_REQUEST",
                outcome="READ_FAILED",
                operation=operation,
            ) from None

        receipt = await self._request(
            "POST",
            "/v1/anchors/verify",
            operation=operation,
            response_model=AnchorReceipt,
            payload=request.model_dump(),
        )

        if (
            receipt.cardano_tx_id != request.tx_hash
            or receipt.kind != request.kind
            or receipt.commitment != request.digest
        ):

            raise self._response_error(
                operation,
                mutation=False,
                message="Verification receipt does not match request",
                http_status=200,
            )

        return receipt
