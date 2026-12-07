"""Deterministic procurement evaluation foundation.

Internal MVP policy pending final Midnight contract agreement.
"""

from dataclasses import dataclass
from datetime import datetime
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import HTTPException

from app.services.quotation_validation import (
    validate_complete_quotation,
)


ALGORITHM_VERSION = "draft-1"

COLOMBO = ZoneInfo("Asia/Colombo")


@dataclass(frozen=True)
class Candidate:

    quotation: object
    items: tuple
    supplier: object
    credentials: tuple


@dataclass(frozen=True)
class Disqualification:

    code: str
    reference: str | None = None


@dataclass(frozen=True)
class BidEvaluation:

    quotation_id: UUID
    total_price_minor: int
    submission_sequence: int
    is_eligible: bool
    rank: int | None
    reasons: tuple[Disqualification, ...]


@dataclass(frozen=True)
class EvaluationOutcome:

    status: str
    winner_quotation_id: UUID | None
    results: tuple[BidEvaluation, ...]


def require(condition, message):

    if not condition:
        raise ValueError(message)


def local_date(value):

    require(
        isinstance(value, datetime)
        and value.utcoffset() is not None,
        "Timezone-aware timestamp required.",
    )

    return value.astimezone(COLOMBO).date()


def required_credential_type(criterion):

    parameters = criterion.parameters

    require(
        type(parameters) is dict,
        "Invalid credential parameters.",
    )

    require(
        set(parameters) <= {
            "credential_type",
            "require_verified",
        },
        "Unsupported credential criterion parameter.",
    )

    require(
        parameters.get("require_verified", True) is True,
        "Only verified credential policies are supported.",
    )

    if criterion.criterion_type == "supplier_registration":

        credential_type = parameters.get(
            "credential_type",
            "business_registration",
        )

        require(
            credential_type == "business_registration",
            "Invalid registration credential type.",
        )

    elif criterion.criterion_type == "supplier_credential":

        credential_type = parameters.get("credential_type")

    else:

        raise ValueError("Unsupported tender criterion.")

    require(
        type(credential_type) is str
        and bool(credential_type.strip()),
        "Credential type is required.",
    )

    return credential_type


def validate_rules(tender, tender_items, criteria):

    require(
        tender.evaluation_method == "lowest_price_eligible",
        "Unsupported evaluation method.",
    )

    require(
        tender.currency == "LKR",
        "Unsupported tender currency.",
    )

    require(
        type(tender.budget_minor) is int
        and 0 < tender.budget_minor <= 9007199254740991,
        "Invalid tender budget.",
    )

    require(
        tender.max_delivery_days is None
        or (
            type(tender.max_delivery_days) is int
            and tender.max_delivery_days > 0
        ),
        "Invalid delivery requirement.",
    )

    local_date(tender.submission_deadline)

    require(
        bool(tender_items),
        "Tender has no requested products.",
    )

    item_ids = set()

    for item in tender_items:

        require(
            isinstance(item.id, UUID)
            and item.tender_id == tender.id
            and item.id not in item_ids,
            "Invalid tender item identity.",
        )

        item_ids.add(item.id)

        require(
            type(item.quantity) is int
            and item.quantity > 0,
            "Invalid requested quantity.",
        )

        require(
            type(item.min_warranty_months) is int
            and item.min_warranty_months >= 0,
            "Invalid warranty requirement.",
        )

        specs = item.required_specifications

        require(
            type(specs) is dict,
            "Invalid specification requirements.",
        )

        for key, value in specs.items():

            require(
                type(key) is str
                and bool(key.strip())
                and type(value) in (str, int, bool),
                "Unsupported specification requirement.",
            )

            if key.startswith("min_"):

                require(
                    len(key) > 4
                    and type(value) is int
                    and value >= 0,
                    "Invalid minimum specification.",
                )

            elif key.startswith("max_"):

                raise ValueError(
                    "Maximum specifications are not supported."
                )

    criterion_ids = set()

    for criterion in criteria:

        require(
            criterion.tender_id == tender.id
            and criterion.id not in criterion_ids,
            "Invalid tender criterion identity.",
        )

        criterion_ids.add(criterion.id)

        required_credential_type(criterion)


def specification_matches(key, required, offered):

    if key.startswith("min_"):

        actual = offered.get(key[4:])

        return (
            type(actual) is int
            and actual >= required
        )

    actual = offered.get(key)

    return (
        type(actual) is type(required)
        and actual == required
    )


def credential_is_valid(
    credential,
    supplier_id,
    required_type,
    deadline,
):

    if (
        credential.organization_id != supplier_id
        or credential.credential_type != required_type
        or credential.verification_status != "verified"
        or credential.reviewed_by is None
        or credential.reviewed_at is None
        or credential.reviewed_at.utcoffset() is None
        or credential.reviewed_at > deadline
    ):

        return False

    today = local_date(deadline)

    if (
        credential.issued_on is not None
        and credential.issued_on > today
    ):

        return False

    if (
        credential.expires_on is not None
        and credential.expires_on < today
    ):

        return False

    return True


def evaluate_candidate(
    tender,
    tender_items,
    criteria,
    candidate,
):

    quotation = candidate.quotation
    supplier = candidate.supplier

    require(
        quotation.tender_id == tender.id
        and quotation.status == "accepted"
        and quotation.confirmed_by is not None,
        "Only accepted and confirmed bids may be evaluated.",
    )

    require(
        quotation.submitted_at is not None
        and quotation.submitted_at.utcoffset() is not None
        and tender.published_at
        <= quotation.submitted_at
        < tender.submission_deadline,
        "Invalid accepted submission timestamp.",
    )

    require(
        type(quotation.submission_sequence) is int
        and quotation.submission_sequence > 0,
        "Invalid submission sequence.",
    )

    require(
        supplier.id == quotation.supplier_organization_id
        and supplier.organization_type == "supplier",
        "Supplier identity mismatch.",
    )

    require(
        all(
            item.quotation_id == quotation.id
            for item in candidate.items
        ),
        "Foreign quotation item.",
    )

    require(
        all(
            credential.organization_id == supplier.id
            for credential in candidate.credentials
        ),
        "Foreign supplier credential.",
    )

    # Invalid accepted financial data is an integrity
    # failure, not an ordinary disqualification.

    try:

        validate_complete_quotation(
            quotation,
            candidate.items,
            {item.id for item in tender_items},
            today=local_date(quotation.submitted_at),
        )

    except HTTPException as exc:

        raise ValueError(
            "Accepted quotation data is inconsistent."
        ) from exc

    reasons = []

    def reject(code, reference=None):

        reasons.append(
            Disqualification(code, reference)
        )

    if supplier.is_active is not True:

        reject("SUPPLIER_INACTIVE")

    if quotation.total_price_minor > tender.budget_minor:

        reject("BUDGET_EXCEEDED")

    if (
        tender.max_delivery_days is not None
        and quotation.delivery_days
        > tender.max_delivery_days
    ):

        reject("DELIVERY_LIMIT_EXCEEDED")

    if quotation.valid_until < local_date(
        tender.submission_deadline
    ):

        reject("QUOTATION_EXPIRED")

    offered_by_item = {}

    for item in candidate.items:

        offered_by_item.setdefault(
            item.tender_item_id,
            [],
        ).append(item)

    for required in sorted(
        tender_items,
        key=lambda item: str(item.id),
    ):

        reference = str(required.id)

        offered = offered_by_item.get(required.id, [])

        if not offered:

            reject("MISSING_TENDER_ITEM", reference)
            continue

        # MVP supports one quoted line per tender item.

        if len(offered) != 1:

            reject("DUPLICATE_TENDER_ITEM", reference)
            continue

        item = offered[0]

        if item.quantity != required.quantity:

            reject("QUANTITY_MISMATCH", reference)

        if required.min_warranty_months > 0 and (
            item.warranty_months is None
            or item.warranty_months
            < required.min_warranty_months
        ):

            reject("WARRANTY_INSUFFICIENT", reference)

        for key, value in sorted(
            required.required_specifications.items()
        ):

            if not specification_matches(
                key,
                value,
                item.specifications,
            ):

                reject(
                    "SPECIFICATION_MISMATCH",
                    f"{reference}:{key}",
                )

    for criterion in sorted(
        criteria,
        key=lambda item: str(item.id),
    ):

        credential_type = required_credential_type(
            criterion
        )

        valid = any(
            credential_is_valid(
                credential,
                supplier.id,
                credential_type,
                tender.submission_deadline,
            )
            for credential in candidate.credentials
        )

        if not valid:

            reject(
                "REQUIRED_CREDENTIAL_MISSING_OR_INVALID",
                str(criterion.id),
            )

    return BidEvaluation(
        quotation_id=quotation.id,
        total_price_minor=quotation.total_price_minor,
        submission_sequence=quotation.submission_sequence,
        is_eligible=not reasons,
        rank=None,
        reasons=tuple(reasons),
    )


def evaluate_bids(
    tender,
    tender_items,
    criteria,
    candidates,
):

    validate_rules(tender, tender_items, criteria)

    results = []
    seen_ids = set()
    seen_sequences = set()
    seen_suppliers = set()

    for candidate in candidates:

        quotation = candidate.quotation

        require(
            quotation.id not in seen_ids,
            "Duplicate quotation identity.",
        )

        require(
            quotation.submission_sequence
            not in seen_sequences,
            "Duplicate submission sequence.",
        )

        require(
            quotation.supplier_organization_id
            not in seen_suppliers,
            "Duplicate supplier quotation.",
        )

        result = evaluate_candidate(
            tender,
            tender_items,
            criteria,
            candidate,
        )

        seen_ids.add(quotation.id)
        seen_sequences.add(quotation.submission_sequence)
        seen_suppliers.add(quotation.supplier_organization_id)

        results.append(result)

    eligible = sorted(
        (
            result
            for result in results
            if result.is_eligible
        ),
        key=lambda result: (
            result.total_price_minor,
            result.submission_sequence,
        ),
    )

    ranks = {
        result.quotation_id: index
        for index, result in enumerate(eligible, start=1)
    }

    ranked_results = tuple(
        BidEvaluation(
            quotation_id=result.quotation_id,
            total_price_minor=result.total_price_minor,
            submission_sequence=result.submission_sequence,
            is_eligible=result.is_eligible,
            rank=ranks.get(result.quotation_id),
            reasons=result.reasons,
        )
        for result in sorted(
            results,
            key=lambda row: row.submission_sequence,
        )
    )

    return EvaluationOutcome(
        status="completed" if eligible else "no_eligible",
        winner_quotation_id=(
            eligible[0].quotation_id
            if eligible else None
        ),
        results=ranked_results,
    )
