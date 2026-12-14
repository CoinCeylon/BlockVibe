"""Atomic preparation of a tender's complete frozen bid set."""

import os

from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import select

from app.core.commitments import (
    COMMITMENT_VERSION,
    canonical,
    commitment,
    frozen_bid_set,
    is_hash,
    new_salt,
    sha256,
)

from app.models import (
    Tender,
    BidCommitment,
    BlockchainAnchor,
    BlockchainOperation,
    AuditLog,
)

from app.services.tender_closure import (
    lock_closure_snapshot,
)

from app.services.rule_payload import (
    build_draft_rule_payload,
    PAYLOAD_VERSION,
    serialize_deadline,
)

from app.services.bid_prepare import (
    BID_PAYLOAD_VERSION,
)


@dataclass(frozen=True)
class PreparedFrozenSet:

    tender_id: UUID
    rule_version: int
    rule_commitment: str
    bid_count: int
    commitment: str | None
    anchor_id: UUID | None
    operation_id: UUID | None
    state: str


def build_frozen_payload(snapshot):

    if not 1 <= len(snapshot.bids) <= 5:

        raise HTTPException(
            409,
            "Unsupported nonempty frozen bid-set size.",
        )

    bids = [
        {
            "bid_id": str(bid.quotation_id),
            "bid_commitment": bid.bid_commitment,
        }
        for bid in snapshot.bids
    ]

    if (
        len({bid["bid_id"] for bid in bids})
        != len(bids)
        or not all(
            is_hash(bid["bid_commitment"])
            for bid in bids
        )
    ):

        raise HTTPException(
            409,
            "Invalid frozen bid identities.",
        )

    bids.sort(
        key=lambda bid: bid["bid_id"].encode(
            "utf-16-be"
        )
    )

    return {
        "tender_id": str(snapshot.tender_id),
        "bids": bids,
    }


def prepare_frozen_set(
    db,
    context,
    tender_id,
    expected_rule_version,
):

    try:

        if (
            context.role != "buyer"
            or context.organization_type != "buyer"
        ):

            raise HTTPException(
                403,
                "Buyer permissions required.",
            )

        if (
            os.environ.get(
                "FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION"
            ) != PAYLOAD_VERSION
            or os.environ.get(
                "FAIRTENDER_APPROVED_BID_PAYLOAD_VERSION"
            ) != BID_PAYLOAD_VERSION
        ):

            raise HTTPException(
                503,
                "Tender closure is not enabled.",
            )

        snapshot = lock_closure_snapshot(
            db,
            context,
            tender_id,
            expected_rule_version,
        )

        tender = db.get(Tender, tender_id)

        rule_anchor = db.execute(
            select(BlockchainAnchor).where(
                BlockchainAnchor.tender_id == tender_id,
                BlockchainAnchor.kind == "rule",
            )
        ).scalar_one()

        try:

            matches = (
                canonical(rule_anchor.payload)
                == canonical(
                    build_draft_rule_payload(db, tender)
                )
            )

        except (ValueError, TypeError, RecursionError):

            matches = False

        if not matches:

            raise HTTPException(
                409,
                "Published rule payload has changed.",
            )

        # Validate committed bid identities and
        # submission sequences against the snapshot.

        for bid in snapshot.bids:

            record = db.execute(
                select(BidCommitment).where(
                    BidCommitment.quotation_id
                    == bid.quotation_id
                )
            ).scalar_one()

            payload = record.payload

            if (
                type(payload) is not dict
                or payload.get("payload_version")
                != BID_PAYLOAD_VERSION
                or payload.get("tender_id")
                != str(tender.id)
                or payload.get("bid_id")
                != str(bid.quotation_id)
                or payload.get("rule_commitment")
                != tender.rule_commitment
                or payload.get("rule_version")
                != tender.rule_version
                or payload.get("submission_sequence")
                != bid.submission_sequence
            ):

                raise HTTPException(
                    409,
                    "Accepted bid identity mismatch.",
                )

        # Zero accepted bids: close without a
        # winner-selection proof or frozen anchor.

        if not snapshot.bids:

            tender.status = "closed"
            tender.closed_at = datetime.now(timezone.utc)

            db.add(
                AuditLog(
                    actor_id=context.user_id,
                    actor_organization_id=context.organization_id,
                    actor_role="buyer",
                    tender_id=tender.id,
                    resource_type="tender",
                    resource_id=tender.id,
                    event_type="TENDER_CLOSED_NO_BIDS",
                    outcome="success",
                    verification_source="backend",
                    event_details={
                        "bid_count": 0,
                        "outcome": "NO_BIDS",
                        "rule_commitment":
                            snapshot.rule_commitment,
                    },
                )
            )

            result = PreparedFrozenSet(
                tender_id=tender.id,
                rule_version=snapshot.rule_version,
                rule_commitment=snapshot.rule_commitment,
                bid_count=0,
                commitment=None,
                anchor_id=None,
                operation_id=None,
                state="NO_BIDS",
            )

            db.flush()
            db.commit()

            return result

        payload = build_frozen_payload(snapshot)

        salt = new_salt()

        digest = commitment(
            "frozen",
            payload,
            salt,
        )

        expected = frozen_bid_set(
            str(tender.id),
            payload["bids"],
            salt,
        )

        if digest != expected:

            raise RuntimeError(
                "Frozen commitment implementation mismatch."
            )

        anchor_id = uuid4()
        operation_id = uuid4()

        db.add(
            BlockchainAnchor(
                id=anchor_id,
                tender_id=tender.id,
                quotation_id=None,
                kind="frozen",
                commitment=digest,
                private_salt=salt,
                payload=payload,
                encoding_version=COMMITMENT_VERSION,
                network="preprod",
                status="pending",
                confirmations=0,
            )
        )

        db.flush()

        db.add(
            BlockchainOperation(
                id=operation_id,
                tender_id=tender.id,
                anchor_id=anchor_id,
                operation_type="anchor",
                idempotency_key=f"anchor:frozen:{digest}",
                request_digest=sha256(
                    canonical({
                        "kind": "frozen",
                        "digest": digest,
                    }).encode("utf-8")
                ),
                state="PENDING",
                attempt_count=0,
            )
        )

        db.add(
            AuditLog(
                actor_id=context.user_id,
                actor_organization_id=context.organization_id,
                actor_role="buyer",
                tender_id=tender.id,
                resource_type="tender",
                resource_id=tender.id,
                event_type="FROZEN_BID_SET_PREPARED",
                outcome="pending",
                verification_source="backend",
                event_details={
                    "rule_commitment":
                        snapshot.rule_commitment,
                    "frozen_bid_set": digest,
                    "bid_count": len(snapshot.bids),
                    "operation_id": str(operation_id),
                },
            )
        )

        result = PreparedFrozenSet(
            tender_id=tender.id,
            rule_version=snapshot.rule_version,
            rule_commitment=snapshot.rule_commitment,
            bid_count=len(snapshot.bids),
            commitment=digest,
            anchor_id=anchor_id,
            operation_id=operation_id,
            state="PENDING",
        )

        # The tender remains published until the
        # frozen anchor is independently verified.
        # The deadline already prevents new bids.
        # The unique frozen anchor prevents duplicates.

        db.flush()
        db.commit()

        return result

    except Exception:

        db.rollback()
        raise
