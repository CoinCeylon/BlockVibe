import httpx

from pydantic import ValidationError

from .config import CardanoConfig

from .escrow_schemas import (
    EscrowAuthorizationEnvelope,
    EscrowLockRequest,
    EscrowTenderRequest,
    EscrowLockReceipt,
    EscrowStatus,
    EscrowOperationEvidence,
)

from .schemas import (
    AnchorOperationEvidence,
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

        # Anchor lookup failures never authorize
        # transaction resubmission.

        if (
            operation == "get_anchor_operation"
            and not mutation
        ):

            lookup_errors = {
                (404, "OPERATION_NOT_FOUND"):
                    "Cardano anchor operation not found",

                (500, "ANCHOR_JOURNAL_INVALID"):
                    "Cardano anchor journal evidence is invalid",
            }

            lookup_message = (
                lookup_errors.get((status, code))
                if isinstance(code, str)
                else None
            )

            if lookup_message is not None:

                return CardanoTransportError(
                    lookup_message,
                    code=code,
                    outcome="READ_FAILED",
                    operation=operation,
                    http_status=status,
                )

        escrow_operations = (
            "lock_escrow",
            "release_escrow",
            "refund_escrow",
            "get_escrow_status",
            "get_escrow_operation",
        )

        if (
            operation in escrow_operations
            and isinstance(code, str)
        ):

            # Preserve known pre-execution validation
            # errors without trusting arbitrary messages.

            pre_execution_errors = {
                "lock_escrow": {
                    "INVALID_TENDER_ID",
                    "INVALID_ANCHORS",
                    "WALLET_MISMATCH",
                },

                "release_escrow": {
                    "INVALID_TENDER_ID",
                },

                "refund_escrow": {
                    "INVALID_TENDER_ID",
                },

                "get_escrow_status": {
                    "INVALID_TENDER_ID",
                },

                "get_escrow_operation": {
                    "INVALID_TENDER_ID",
                },
            }

            if (
                status == 400
                and code in pre_execution_errors[operation]
            ):

                return CardanoValidationError(
                    "Invalid escrow request",
                    code=code,
                    outcome=rejected_outcome,
                    operation=operation,
                    http_status=status,
                )


            # A missing record or an unavailable escrow
            # does not resolve previous uncertainty.

            escrow_errors = {
                (404, "ESCROW_NOT_FOUND"),
                (404, "OPERATION_NOT_FOUND"),
                (409, "ESCROW_NOT_LOCKED"),
                (409, "RELEASE_DEADLINE"),
                (409, "REFUND_TOO_EARLY"),
                (409, "ESCROW_OUTPUT_UNVERIFIED"),
                (409, "ESCROW_UNVERIFIED"),
                (409, "SETTLEMENT_UNVERIFIED"),
            }

            if (status, code) in escrow_errors:

                error_type = (
                    CardanoUncertainOutcomeError
                    if mutation
                    else CardanoTransportError
                )

                return error_type(
                    "Cardano escrow request did not complete",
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


    async def get_anchor_operation(
        self,
        kind: AnchorKind,
        digest: str,
    ) -> AnchorOperationEvidence:

        operation = "get_anchor_operation"

        try:

            request = AnchorRequest(
                kind=kind,
                digest=digest,
            )

        except ValidationError:

            raise CardanoValidationError(
                "Invalid anchor operation request",
                code="INVALID_COMMITMENT",
                outcome="READ_FAILED",
                operation=operation,
            ) from None

        evidence = await self._request(
            "POST",
            "/v1/anchors/operation",
            operation=operation,
            response_model=AnchorOperationEvidence,
            payload=request.model_dump(),
            authenticated=True,
            mutation=False,
        )

        if (
            evidence.kind != request.kind
            or evidence.commitment != request.digest
        ):

            raise self._response_error(
                operation,
                mutation=False,
                message=(
                    "Anchor operation evidence "
                    "does not match request"
                ),
                http_status=200,
            )

        return evidence


    async def lock_escrow(
        self,
        authorization: EscrowAuthorizationEnvelope | dict,
        rule_tx: str,
        frozen_tx: str,
    ) -> EscrowLockReceipt:

        operation = "lock_escrow"

        try:

            request = EscrowLockRequest(
                authorization=authorization,
                rule_tx=rule_tx,
                frozen_tx=frozen_tx,
            )

        except ValidationError:

            raise CardanoValidationError(
                "Invalid escrow lock request",
                code="INVALID_ESCROW_REQUEST",
                outcome="NOT_SUBMITTED",
                operation=operation,
            ) from None

        receipt = await self._request(
            "POST",
            "/v1/escrow/lock",
            operation=operation,
            response_model=EscrowLockReceipt,
            payload=request.model_dump(),
            authenticated=True,
            mutation=True,
        )

        # All signed terms must match, not just the
        # tender identity and payment amount.

        if (
            receipt.terms
            != request.authorization.payload
        ):

            raise self._response_error(
                operation,
                mutation=True,
                message=(
                    "Escrow receipt does not match "
                    "the authorized payment terms"
                ),
                http_status=200,
            )

        return receipt


    @staticmethod
    def _escrow_tender_request(
        tender_id: str,
        operation: str,
        *,
        mutation: bool,
        expected_lock: EscrowLockReceipt | None = None,
    ) -> EscrowTenderRequest:

        try:

            request = EscrowTenderRequest(
                tender_id=tender_id,
            )

            if expected_lock is not None:

                if not isinstance(
                    expected_lock,
                    EscrowLockReceipt,
                ):

                    raise ValueError(
                        "Invalid expected lock receipt"
                    )

                if (
                    expected_lock.terms.tender_id
                    != request.tender_id
                ):

                    raise ValueError(
                        "Expected lock tender mismatch"
                    )

        except (ValidationError, ValueError):

            raise CardanoValidationError(
                "Invalid escrow tender reference",
                code="INVALID_ESCROW_REQUEST",
                outcome=(
                    "NOT_SUBMITTED"
                    if mutation
                    else "READ_FAILED"
                ),
                operation=operation,
            ) from None

        return request


    def _validate_escrow_reference(
        self,
        result: EscrowStatus,
        expected_lock: EscrowLockReceipt | None,
        operation: str,
        *,
        mutation: bool,
    ) -> None:

        if expected_lock is None:

            return

        if (
            result.escrow_tx_id
                != expected_lock.escrow_tx_id

            or result.escrow_output_index
                != expected_lock.escrow_output_index

            or result.amount_lovelace
                != expected_lock.amount_lovelace
        ):

            raise self._response_error(
                operation,
                mutation=mutation,
                message=(
                    "Escrow evidence does not match "
                    "the expected lock reference"
                ),
                http_status=200,
            )

        expected_recipient = None

        if result.status == "RELEASED":

            expected_recipient = (
                expected_lock.terms.supplier_address
            )

        elif result.status == "REFUNDED":

            expected_recipient = (
                expected_lock.terms.buyer_address
            )

        if (
            expected_recipient is not None
            and result.recipient != expected_recipient
        ):

            raise self._response_error(
                operation,
                mutation=mutation,
                message=(
                    "Settlement recipient does not "
                    "match the expected payment terms"
                ),
                http_status=200,
            )


    async def _settle_escrow(
        self,
        tender_id: str,
        *,
        action: str,
        expected_lock: EscrowLockReceipt | None,
    ) -> EscrowStatus:

        if action not in ("release", "refund"):

            raise ValueError(
                "Unsupported escrow settlement action"
            )

        operation = action + "_escrow"

        request = self._escrow_tender_request(
            tender_id,
            operation,
            mutation=True,
            expected_lock=expected_lock,
        )

        result = await self._request(
            "POST",
            "/v1/escrow/" + action,
            operation=operation,
            response_model=EscrowStatus,
            payload=request.model_dump(),
            authenticated=True,
            mutation=True,
        )

        expected_status = (
            "RELEASED"
            if action == "release"
            else "REFUNDED"
        )

        if result.status != expected_status:

            raise self._response_error(
                operation,
                mutation=True,
                message=(
                    "Escrow settlement outcome does "
                    "not match the requested action"
                ),
                http_status=200,
            )

        self._validate_escrow_reference(
            result,
            expected_lock,
            operation,
            mutation=True,
        )

        return result


    async def release_escrow(
        self,
        tender_id: str,
        *,
        expected_lock: EscrowLockReceipt | None = None,
    ) -> EscrowStatus:

        return await self._settle_escrow(
            tender_id,
            action="release",
            expected_lock=expected_lock,
        )


    async def refund_escrow(
        self,
        tender_id: str,
        *,
        expected_lock: EscrowLockReceipt | None = None,
    ) -> EscrowStatus:

        return await self._settle_escrow(
            tender_id,
            action="refund",
            expected_lock=expected_lock,
        )


    async def get_escrow_status(
        self,
        tender_id: str,
        *,
        expected_lock: EscrowLockReceipt | None = None,
    ) -> EscrowStatus:

        operation = "get_escrow_status"

        request = self._escrow_tender_request(
            tender_id,
            operation,
            mutation=False,
            expected_lock=expected_lock,
        )

        result = await self._request(
            "POST",
            "/v1/escrow/status",
            operation=operation,
            response_model=EscrowStatus,
            payload=request.model_dump(),
            authenticated=True,
            mutation=False,
        )

        self._validate_escrow_reference(
            result,
            expected_lock,
            operation,
            mutation=False,
        )

        return result


    async def get_escrow_operation(
        self,
        tender_id: str,
    ) -> EscrowOperationEvidence:

        operation = "get_escrow_operation"

        request = self._escrow_tender_request(
            tender_id,
            operation,
            mutation=False,
        )

        return await self._request(
            "POST",
            "/v1/escrow/operation",
            operation=operation,
            response_model=EscrowOperationEvidence,
            payload=request.model_dump(),
            authenticated=True,
            mutation=False,
        )
