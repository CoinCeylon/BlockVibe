from typing import Literal


OperationOutcome = Literal[
    "NOT_SUBMITTED",
    "UNCERTAIN",
    "READ_FAILED",
]


class CardanoError(Exception):

    def __init__(
        self,
        message: str,
        *,
        code: str,
        outcome: OperationOutcome,
        operation: str,
        http_status: int | None = None,
    ) -> None:

        super().__init__(message)

        self.code = code
        self.outcome = outcome
        self.operation = operation
        self.http_status = http_status

    @property
    def requires_reconciliation(self) -> bool:

        return self.outcome == "UNCERTAIN"

    def to_dict(self) -> dict:

        return {
            "code": self.code,
            "message": str(self),
            "operation": self.operation,
            "http_status": self.http_status,
            "outcome": self.outcome,
            "requires_reconciliation":
                self.requires_reconciliation,
        }


class CardanoValidationError(CardanoError):
    pass


class CardanoAuthenticationError(CardanoError):
    pass


class CardanoBusyError(CardanoError):
    pass


class CardanoConflictError(CardanoError):
    pass


class CardanoTransportError(CardanoError):
    pass


class CardanoUncertainOutcomeError(CardanoError):
    pass


class CardanoReconciliationRequiredError(
    CardanoUncertainOutcomeError
):
    pass


class CardanoResponseValidationError(CardanoError):
    pass
