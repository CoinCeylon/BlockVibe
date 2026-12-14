"""DEMO procurement award, complete delivery and inspection, scoped auditor reads."""
import os
from datetime import datetime, timedelta, timezone
from uuid import uuid4
from fastapi import HTTPException
from sqlalchemy import select
from app.models import (Tender, TenderItem, Quotation, Evaluation, Contract, Delivery,
    DeliveryInspection, EscrowTransaction, BlockchainAnchor, BlockchainOperation, AuditLog)
from app.services.evaluation_service import all_rows, one, read_evaluation, require
from app.services.bid_submission import ensure_submission_enabled
from app.services.evaluation_engine import local_date
from app.services.rule_payload import serialize_deadline


def gate(name):
    if os.environ.get(name) != "1":
        raise HTTPException(503,"DEMO lifecycle execution is not enabled.")
    ensure_submission_enabled()


def buyer_tender(db,context,tender_id,lock=False):
    if context.role != "buyer" or context.organization_type != "buyer":
        raise HTTPException(403,"Buyer permissions required.")
    stmt=select(Tender).where(Tender.id==tender_id,Tender.buyer_organization_id==context.organization_id)
    if lock: stmt=stmt.with_for_update()
    tender=db.execute(stmt.execution_options(populate_existing=True)).scalar_one_or_none()
    if tender is None: raise HTTPException(404,"Tender not found.")
    return tender


def contract_access(db,context,contract_id,*,lock=False,role=None):
    if role and (context.role!=role or context.organization_type!=role):
        raise HTTPException(403,"Insufficient contract permissions.")
    stmt=select(Contract).where(Contract.id==contract_id)
    if context.role in ("buyer","auditor"):
        stmt=stmt.where(Contract.buyer_organization_id==context.organization_id)
    elif context.role=="supplier":
        stmt=stmt.where(Contract.supplier_organization_id==context.organization_id)
    else: raise HTTPException(403,"Insufficient contract permissions.")
    row=db.execute(stmt.execution_options(populate_existing=True)).scalar_one_or_none()
    if row is None: raise HTTPException(404,"Contract not found.")
    if lock:
        tender=db.execute(select(Tender).where(Tender.id==row.tender_id).with_for_update().execution_options(populate_existing=True)).scalar_one()
        row=db.execute(stmt.with_for_update().execution_options(populate_existing=True)).scalar_one()
        require(tender.buyer_organization_id==row.buyer_organization_id and tender.status=="awarded")
    return row


def contract_view(c):
    return dict(contract_id=c.id,reference=c.reference,tender_id=c.tender_id,evaluation_id=c.evaluation_id,
        quotation_id=c.quotation_id,buyer_organization_id=c.buyer_organization_id,
        supplier_organization_id=c.supplier_organization_id,contract_value_minor=c.contract_value_minor,
        currency=c.currency,terms=c.terms,authorization_mode=c.authorization_mode,awarded_at=c.awarded_at,
        delivery_due_at=c.delivery_due_at,status=c.status)


def event(db,context,c,name,details,*,resource_type="contract",resource_id=None,outcome="success",event_id=None):
    row=AuditLog(id=event_id or uuid4(),actor_id=context.user_id,actor_organization_id=context.organization_id,
        actor_role=context.role,tender_id=c.tender_id,quotation_id=c.quotation_id,contract_id=c.id,
        event_type=name,resource_type=resource_type,resource_id=resource_id or c.id,
        outcome=outcome,verification_source="backend",event_details=details)
    db.add(row)
    return row


def demo_record(db,c):
    row=one(db,AuditLog,AuditLog.contract_id==c.id,AuditLog.event_type=="DEMO_AUTHORIZATION_APPROVED",AuditLog.outcome=="success")
    d=row.event_details
    ev=one(db,Evaluation,Evaluation.id==c.evaluation_id)
    require(d.get("authorization_source")=="DEMO_BACKEND_POLICY"
        and d.get("tender_id")==str(c.tender_id) and d.get("evaluation_id")==str(c.evaluation_id)
        and d.get("winner_id")==str(c.quotation_id) and d.get("buyer_organization_id")==str(c.buyer_organization_id)
        and d.get("supplier_organization_id")==str(c.supplier_organization_id)
        and d.get("rule_commitment")==ev.rule_commitment and d.get("frozen_bid_set")==ev.frozen_bid_set
        and d.get("algorithm_version")==ev.algorithm_version and ev.status=="completed"
        and ev.winner_quotation_id==c.quotation_id and c.authorization_mode=="DEMO")
    return row


def award_contract(db,context,tender_id,request):
    try:
        tender=buyer_tender(db,context,tender_id,True)
        result=read_evaluation(db,context,tender_id)
        require(result["status"]=="COMPLETED" and result["evaluation_id"]==request.expected_evaluation_id
                and result["winner_quotation_id"]==request.expected_winner_quotation_id,"Winner or evaluation mismatch.")
        existing=all_rows(db,Contract,Contract.tender_id==tender_id)
        if existing:
            require(len(existing)==1 and existing[0].evaluation_id==request.expected_evaluation_id
                    and existing[0].quotation_id==request.expected_winner_quotation_id and existing[0].terms==request.terms)
            demo_record(db,existing[0]); return contract_view(existing[0])
        gate("FAIRTENDER_DEMO_AWARD_ENABLED")
        require(tender.status=="evaluated")
        q=one(db,Quotation,Quotation.id==request.expected_winner_quotation_id,Quotation.tender_id==tender_id)
        now=datetime.now(timezone.utc); cid=uuid4()
        require(q.status=="accepted" and q.supplier_organization_id==result["winner_supplier_organization_id"]
                and q.total_price_minor>0 and type(q.delivery_days) is int and q.delivery_days>0)
        c=Contract(id=cid,tender_id=tender_id,evaluation_id=result["evaluation_id"],quotation_id=q.id,
            buyer_organization_id=context.organization_id,supplier_organization_id=q.supplier_organization_id,
            awarded_by=context.user_id,reference="FTC-"+cid.hex.upper(),contract_value_minor=q.total_price_minor,
            currency="LKR",terms=request.terms,authorization_mode="DEMO",awarded_at=now,
            delivery_due_at=now+timedelta(days=q.delivery_days),status="awarded")
        db.add(c); tender.status="awarded"; db.flush()
        event(db,context,c,"DEMO_AUTHORIZATION_APPROVED",dict(authorization_source="DEMO_BACKEND_POLICY",
            tender_id=str(tender_id),evaluation_id=str(c.evaluation_id),winner_id=str(q.id),
            buyer_organization_id=str(c.buyer_organization_id),supplier_organization_id=str(c.supplier_organization_id),
            rule_commitment=result["rule_commitment"],frozen_bid_set=result["frozen_bid_set"],
            algorithm_version=result["algorithm_version"],created_at=serialize_deadline(now)))
        event(db,context,c,"CONTRACT_AWARDED",dict(authorization_mode="DEMO",evaluation_id=str(c.evaluation_id)))
        db.flush(); result=contract_view(c); db.commit(); return result
    except Exception:
        db.rollback(); raise


def tender_contract(db,context,tender_id):
    c=db.execute(select(Contract).where(Contract.tender_id==tender_id)).scalar_one_or_none()
    if c is None: raise HTTPException(404,"Contract not found.")
    return contract_view(contract_access(db,context,c.id))


def delivery_view(d):
    return dict(delivery_id=d.id,contract_id=d.contract_id,delivery_sequence=d.delivery_sequence,
        delivery_reference=d.delivery_reference,delivery_date=d.delivery_date,delivered_items=d.delivered_items,
        notes=d.notes,submitted_at=d.submitted_at,status=d.status)


def contract_items(db,c):
    return {str(r.id):r.quantity for r in all_rows(db,TenderItem,TenderItem.tender_id==c.tender_id)}


def locked_escrow(db,c):
    e=one(db,EscrowTransaction,EscrowTransaction.contract_id==c.id)
    require(e.escrow_status=="LOCKED" and e.confirmations>=2 and e.escrow_tx_id is not None,
            "Confirmed locked escrow required.")
    op=one(db,BlockchainOperation,BlockchainOperation.contract_id==c.id,BlockchainOperation.operation_type=="lock")
    require(op.state=="COMPLETED" and op.cardano_tx_id==op.reported_tx_id==e.escrow_tx_id and op.attempt_count==1,
            "Escrow lock operation not confirmed.")
    require(not all_rows(db,BlockchainOperation,BlockchainOperation.contract_id==c.id,
            BlockchainOperation.operation_type.in_(["release","refund"])),"Settlement already started.")
    return e


def submit_delivery(db,context,contract_id,request):
    try:
        c=contract_access(db,context,contract_id,lock=True,role="supplier")
        items=[i.model_dump(mode="json") for i in request.delivered_items]
        supplied={i["tender_item_id"]:i["quantity"] for i in items}
        require(len(supplied)==len(items) and supplied==contract_items(db,c),"Full exact contract quantities required.")
        existing=all_rows(db,Delivery,Delivery.contract_id==c.id)
        if existing:
            d=existing[0]; require(len(existing)==1 and d.delivery_reference==request.delivery_reference
                and d.delivery_date==request.delivery_date and d.delivered_items==items and d.notes==request.notes,
                "Delivery already exists."); return delivery_view(d)
        gate("FAIRTENDER_DEMO_AWARD_ENABLED")
        require(c.status=="awarded" and request.delivery_reference.strip(),"Contract not ready for delivery.")
        escrow=locked_escrow(db,c)
        now=datetime.now(timezone.utc)
        require(int(now.timestamp()*1000)<escrow.deadline_ms and request.delivery_date<=local_date(now)
                and request.delivery_date>=local_date(c.awarded_at),"Invalid delivery date or expired escrow.")
        require(not all_rows(db,Delivery,Delivery.delivery_reference==request.delivery_reference),"Delivery reference already used.")
        d=Delivery(id=uuid4(),contract_id=c.id,submitted_by=context.user_id,delivery_sequence=1,
            delivery_reference=request.delivery_reference,delivery_date=request.delivery_date,delivered_items=items,
            evidence_documents=[],notes=request.notes,submitted_at=now,status="submitted")
        db.add(d); c.status="in_delivery"; db.flush()
        event(db,context,c,"DELIVERY_SUBMITTED",{},resource_type="delivery",resource_id=d.id)
        result=delivery_view(d); db.commit(); return result
    except Exception:
        db.rollback(); raise


def inspection_view(c,i):
    return dict(inspection_id=i.id,delivery_id=i.delivery_id,decision=i.decision,inspection_results=i.inspection_results,
                notes=i.notes,inspected_at=i.inspected_at,contract_status=c.status,
                escrow_release_eligible=i.decision=="accepted" and c.status=="delivery_accepted")


def inspect_delivery(db,context,delivery_id,request):
    try:
        d=db.get(Delivery,delivery_id)
        if d is None: raise HTTPException(404,"Delivery not found.")
        c=contract_access(db,context,d.contract_id,lock=True,role="buyer")
        d=one(db,Delivery,Delivery.id==delivery_id,Delivery.contract_id==c.id)
        results=[i.model_dump(mode="json") for i in request.inspection_results]
        quantities=contract_items(db,c)
        supplied={r["tender_item_id"]:r for r in results}
        require(len(supplied)==len(results) and set(supplied)==set(quantities)
            and all(r["quantity_accepted"]<=quantities[k] for k,r in supplied.items()),"Invalid inspection quantities.")
        if request.decision=="accepted":
            require(all(r["passed"] and r["quantity_accepted"]==quantities[k] for k,r in supplied.items()),"Every item must pass.")
        else:
            if not request.notes or not request.notes.strip(): raise HTTPException(422,"Rejection notes required.")
        existing=all_rows(db,DeliveryInspection,DeliveryInspection.delivery_id==d.id)
        if existing:
            i=existing[0]; require(len(existing)==1 and i.decision==request.decision and i.inspection_results==results
                and i.notes==request.notes,"Inspection already finalized."); return inspection_view(c,i)
        gate("FAIRTENDER_DEMO_AWARD_ENABLED")
        require(c.status=="in_delivery" and d.status=="submitted")
        locked_escrow(db,c)
        i=DeliveryInspection(id=uuid4(),delivery_id=d.id,inspected_by=context.user_id,
            inspection_results=results,decision=request.decision,notes=request.notes,inspected_at=datetime.now(timezone.utc))
        d.status=request.decision; c.status="delivery_accepted" if request.decision=="accepted" else "disputed"
        db.add(i); db.flush()
        event(db,context,c,"DELIVERY_INSPECTED",dict(decision=i.decision),resource_type="inspection",resource_id=i.id)
        result=inspection_view(c,i); db.commit(); return result
    except Exception:
        db.rollback(); raise


def auditor_tender(db,context,tender_id):
    if context.role!="auditor": raise HTTPException(403,"Auditor permissions required.")
    t=db.execute(select(Tender).where(Tender.id==tender_id,Tender.buyer_organization_id==context.organization_id,
                Tender.published_at.is_not(None))).scalar_one_or_none()
    if t is None: raise HTTPException(404,"Tender not found.")
    return t


def auditor_records(db,context,tender_id):
    t=auditor_tender(db,context,tender_id)
    finished=t.closed_at is not None
    anchors=all_rows(db,BlockchainAnchor,BlockchainAnchor.tender_id==tender_id)
    ev=db.execute(select(Evaluation).where(Evaluation.tender_id==tender_id)).scalar_one_or_none() if finished else None
    c=db.execute(select(Contract).where(Contract.tender_id==tender_id)).scalar_one_or_none() if finished else None
    e=db.execute(select(EscrowTransaction).where(EscrowTransaction.tender_id==tender_id)).scalar_one_or_none() if finished else None
    return dict(tender_id=t.id,reference=t.reference,tender_status=t.status,rule_commitment=t.rule_commitment,
        frozen_bid_set=t.frozen_bid_set,accepted_bid_count=len(all_rows(db,Quotation,Quotation.tender_id==t.id,Quotation.status=="accepted")) if finished else None,
        anchors=[dict(kind=a.kind,commitment=a.commitment,cardano_tx_id=a.cardano_tx_id,network=a.network,status=a.status,
            confirmations=a.confirmations,explorer_url=a.explorer_url) for a in anchors if finished or a.kind=="rule"],
        evaluation=dict(evaluation_id=ev.id,status=ev.status,winner_quotation_id=ev.winner_quotation_id,algorithm_version=ev.algorithm_version) if ev else None,
        verification=None,contract=dict(contract_id=c.id,status=c.status,authorization_mode=c.authorization_mode) if c else None,
        escrow=dict(escrow_id=e.id,status=e.escrow_status,authorization_mode=e.authorization_mode,network=e.network,
            amount_lovelace=e.amount_lovelace,escrow_tx_id=e.escrow_tx_id,settlement_tx_id=e.settlement_tx_id) if e else None)


def auditor_events(db,context,tender_id,limit,offset):
    t=auditor_tender(db,context,tender_id)
    stmt=select(AuditLog).where(AuditLog.tender_id==tender_id)
    if t.closed_at is None: stmt=stmt.where(AuditLog.quotation_id.is_(None),AuditLog.contract_id.is_(None))
    rows=db.execute(stmt.order_by(AuditLog.created_at.desc(),AuditLog.id).limit(limit).offset(offset)).scalars().all()
    # Never return arbitrary audit details: signing requests and private evidence are stored internally.
    return dict(items=[dict(event_id=r.id,event_type=r.event_type,actor_role=r.actor_role,resource_type=r.resource_type,
        resource_id=r.resource_id,outcome=r.outcome,verification_source=r.verification_source,event_details={},created_at=r.created_at)
        for r in rows],limit=limit,offset=offset)
