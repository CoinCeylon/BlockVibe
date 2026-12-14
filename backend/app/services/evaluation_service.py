"""Atomic deterministic evaluation of the committed accepted bid set."""
from dataclasses import asdict
from datetime import datetime, timezone
from uuid import uuid4
from fastapi import HTTPException
from sqlalchemy import select
from app.core.commitments import COMMITMENT_VERSION, canonical, is_hash, verify_commitment
from app.models import (Tender, TenderItem, TenderCriterion, Quotation, QuotationItem,
    BidCommitment, BlockchainAnchor, BlockchainOperation, Organization, SupplierCredential,
    Evaluation, EvaluationResult, AuditLog)
from app.services.bid_prepare import build_bid_payload
from app.services.bid_submission import ensure_submission_enabled
from app.services.closure_service import get_closure_status
from app.services.rule_payload import build_rule_payload_from_records, serialize_deadline
from app.services.tender_closure import validate_anchor_operation
from app.services.evaluation_engine import Candidate, evaluate_bids, ALGORITHM_VERSION


def require(condition, detail="Procurement evidence requires review."):
    if not condition:
        raise HTTPException(409, detail)


def one(db, model, *conditions):
    rows = db.execute(select(model).where(*conditions).execution_options(populate_existing=True)).scalars().all()
    require(len(rows) == 1, "Unique procurement evidence required.")
    return rows[0]


def all_rows(db, model, *conditions, lock=False):
    stmt = select(model).where(*conditions).order_by(model.id).execution_options(populate_existing=True)
    if lock:
        stmt = stmt.with_for_update()
    return db.execute(stmt).scalars().all()


def anchor_for(db, tender_id, kind, quote_id=None):
    a = one(db, BlockchainAnchor, BlockchainAnchor.tender_id == tender_id,
            BlockchainAnchor.kind == kind, BlockchainAnchor.quotation_id == quote_id)
    op = one(db, BlockchainOperation, BlockchainOperation.anchor_id == a.id)
    validate_anchor_operation(a, op, tender_id)
    return a


def read_evaluation(db, context, tender_id):
    closure = get_closure_status(db, context, tender_id)
    tender = db.get(Tender, tender_id)
    base = dict(evaluation_id=None, tender_id=tender_id, status="NOT_STARTED",
        rule_commitment=closure.rule_commitment, frozen_bid_set=closure.frozen_bid_set,
        evaluation_method=tender.evaluation_method, algorithm_version=ALGORITHM_VERSION,
        winner_quotation_id=None, winner_supplier_organization_id=None, evaluated_at=None, results=[])
    evaluations = all_rows(db, Evaluation, Evaluation.tender_id == tender_id)
    if closure.closure_state == "NO_BIDS":
        require(not evaluations, "Unexpected empty-tender evaluation.")
        return dict(base, status="NO_BIDS")
    if not evaluations:
        return base
    require(len(evaluations) == 1 and closure.closure_state == "CLOSED", "Evaluation closure evidence mismatch.")
    ev = evaluations[0]
    require(ev.rule_commitment == closure.rule_commitment and ev.frozen_bid_set == closure.frozen_bid_set
            and ev.algorithm_version == ALGORITHM_VERSION and ev.evaluation_method == tender.evaluation_method)
    base.update(evaluation_id=ev.id, evaluated_at=ev.evaluated_at)
    if ev.status in ("pending", "failed"):
        require(ev.winner_quotation_id is None)
        return dict(base, status=ev.status.upper())
    require(ev.status in ("completed", "no_eligible") and ev.evaluated_at is not None
            and tender.status in ("evaluated", "awarded"))
    frozen = anchor_for(db, tender_id, "frozen")
    expected = {v["bid_id"]: v["bid_commitment"] for v in frozen.payload["bids"]}
    rows = all_rows(db, EvaluationResult, EvaluationResult.evaluation_id == ev.id)
    require(len(rows) == len(expected) == closure.accepted_bid_count)
    results = []
    for row in rows:
        d = row.eligibility_details
        q = db.get(Quotation, row.quotation_id)
        require(q is not None and q.tender_id == tender_id and q.status == "accepted"
                and expected.get(str(q.id)) == d.get("bid_commitment")
                and str(q.supplier_organization_id) == d.get("supplier_organization_id")
                and type(d.get("submission_sequence")) is int
                and d["submission_sequence"] == q.submission_sequence
                and q.total_price_minor == row.total_price_minor)
        results.append(dict(quotation_id=q.id, supplier_organization_id=q.supplier_organization_id,
            total_price_minor=row.total_price_minor, submission_sequence=d["submission_sequence"],
            is_eligible=row.is_eligible, rank=row.rank, disqualification_reasons=row.disqualification_reasons))
    require({str(r["quotation_id"]) for r in results} == set(expected))
    ranked = sorted((r for r in results if r["is_eligible"]), key=lambda r:(r["total_price_minor"],r["submission_sequence"]))
    require(all(r["rank"] == i for i,r in enumerate(ranked,1)))
    require(all((r["rank"] is None and bool(r["disqualification_reasons"])) if not r["is_eligible"]
                else not r["disqualification_reasons"] for r in results))
    winner = ranked[0] if ranked else None
    require((ev.status == "completed") == bool(winner)
            and ev.winner_quotation_id == (winner["quotation_id"] if winner else None))
    return dict(base, status="COMPLETED" if winner else "NO_ELIGIBLE_BID",
        winner_quotation_id=winner["quotation_id"] if winner else None,
        winner_supplier_organization_id=winner["supplier_organization_id"] if winner else None,
        results=sorted(results,key=lambda r:r["submission_sequence"]))


def evaluate_tender(db, context, tender_id, expected_frozen_bid_set):
    try:
        current = read_evaluation(db, context, tender_id)
        require(is_hash(expected_frozen_bid_set) and current["frozen_bid_set"] == expected_frozen_bid_set,
                "Frozen commitment mismatch.")
        if current["status"] in ("COMPLETED", "NO_ELIGIBLE_BID"):
            return current
        require(current["status"] == "NOT_STARTED", "Evaluation already exists or requires review.")
        ensure_submission_enabled()
        tender = db.get(Tender, tender_id)
        closure = get_closure_status(db, context, tender_id)
        require(tender.status == "closed" and closure.closure_state == "CLOSED", "Tender is not closed.")
        items = all_rows(db, TenderItem, TenderItem.tender_id == tender_id, lock=True)
        criteria = all_rows(db, TenderCriterion, TenderCriterion.tender_id == tender_id, lock=True)
        rule = anchor_for(db, tender_id, "rule")
        require(rule.commitment == tender.rule_commitment
                and verify_commitment("rule", rule.payload, rule.private_salt, rule.commitment)
                and canonical(rule.payload) == canonical(build_rule_payload_from_records(tender,items,criteria)),
                "Committed rules changed.")
        frozen = anchor_for(db, tender_id, "frozen")
        quotes = all_rows(db, Quotation, Quotation.tender_id == tender_id, Quotation.status == "accepted", lock=True)
        require(1 <= len(quotes) <= 5)
        candidates, commitments, details = [], [], {}
        for q in quotes:
            record = one(db, BidCommitment, BidCommitment.quotation_id == q.id)
            a = anchor_for(db, tender_id, "bid", q.id)
            require(record.encoding_version == COMMITMENT_VERSION and record.commitment_hash == a.commitment
                    and verify_commitment("bid",record.payload,record.private_salt,record.commitment_hash))
            evidence = record.payload["confirmation"]
            require(evidence["confirmed_by"] == str(q.confirmed_by))
            lines = all_rows(db, QuotationItem, QuotationItem.quotation_id == q.id, lock=True)
            rebuilt = build_bid_payload(tender,q,lines,{i.id for i in items},evidence=evidence,
                        submission_sequence=q.submission_sequence,requested_at=q.submitted_at)
            require(canonical(rebuilt) == canonical(record.payload), "Accepted quotation differs from commitment.")
            supplier = one(db, Organization, Organization.id == q.supplier_organization_id)
            credentials = all_rows(db, SupplierCredential, SupplierCredential.organization_id == supplier.id, lock=True)
            candidates.append(Candidate(q,tuple(lines),supplier,tuple(credentials)))
            commitments.append(dict(bid_id=str(q.id),bid_commitment=record.commitment_hash))
            details[q.id] = dict(bid_commitment=record.commitment_hash,
                supplier_organization_id=str(supplier.id),submission_sequence=q.submission_sequence,
                supplier_active=supplier.is_active,
                credentials=[dict(id=str(c.id),credential_type=c.credential_type,verification_status=c.verification_status,
                    reviewed_by=str(c.reviewed_by) if c.reviewed_by else None,
                    reviewed_at=serialize_deadline(c.reviewed_at) if c.reviewed_at else None,
                    issued_on=c.issued_on.isoformat() if c.issued_on else None,
                    expires_on=c.expires_on.isoformat() if c.expires_on else None) for c in credentials])
        commitments.sort(key=lambda x:x["bid_id"].encode("utf-16-be"))
        require(canonical(frozen.payload) == canonical(dict(tender_id=str(tender_id),bids=commitments)))
        outcome = evaluate_bids(tender,items,criteria,candidates)
        now = datetime.now(timezone.utc)
        ev = Evaluation(id=uuid4(), tender_id=tender.id, evaluated_by=context.user_id,
            winner_quotation_id=outcome.winner_quotation_id,rule_commitment=tender.rule_commitment,
            frozen_bid_set=tender.frozen_bid_set,evaluation_method=tender.evaluation_method,
            algorithm_version=ALGORITHM_VERSION,status=outcome.status,evaluated_at=now)
        db.add(ev); db.flush()
        for r in outcome.results:
            db.add(EvaluationResult(evaluation_id=ev.id,quotation_id=r.quotation_id,
                total_price_minor=r.total_price_minor,is_eligible=r.is_eligible,rank=r.rank,
                disqualification_reasons=[asdict(x) for x in r.reasons],eligibility_details=details[r.quotation_id]))
        tender.status = "evaluated"
        db.add(AuditLog(actor_id=context.user_id,actor_organization_id=context.organization_id,
            actor_role="buyer",tender_id=tender.id,event_type="TENDER_EVALUATED",resource_type="evaluation",
            resource_id=ev.id,outcome="success",verification_source="backend",
            event_details=dict(evaluation_id=str(ev.id),status=outcome.status,algorithm_version=ALGORITHM_VERSION,
                               rule_commitment=tender.rule_commitment,frozen_bid_set=tender.frozen_bid_set)))
        db.flush()
        result = read_evaluation(db,context,tender_id)
        db.commit()
        return result
    except (ValueError,TypeError,KeyError,AttributeError,RecursionError):
        db.rollback()
        raise HTTPException(409,"Evaluation evidence is inconsistent.") from None
    except Exception:
        db.rollback()
        raise
