"""Guarded DEMO escrow orchestration with immutable signed request evidence."""
import asyncio
import os
from datetime import datetime, timezone
from uuid import uuid4
from fastapi import HTTPException
from app.core.commitments import canonical, is_hash, sha256
from app.models import (Tender, Contract, Quotation, Evaluation, AuditLog, EscrowTransaction, BlockchainOperation,
                        Delivery, DeliveryInspection)
from app.integrations.cardano import CardanoClient, CardanoConfig, EscrowLockRequest, EscrowLockReceipt
from app.services.bid_prepare import BID_PAYLOAD_VERSION, RULE_PAYLOAD_VERSION
from app.services.evaluation_service import all_rows, one, read_evaluation, require, anchor_for
from app.services.demo_lifecycle import contract_access, demo_record, event, gate
from app.services.runtime_signer import invoke_runtime_signer, fingerprint, validate_signed_request, trusted_config
from app.services.publication_orchestrator import run_database_phase


def now_ms(): return int(datetime.now(timezone.utc).timestamp()*1000)


def escrow_gate(): gate("FAIRTENDER_DEMO_ESCROW_ENABLED")


def configured_deadline(c):
    try:
        window=int(os.environ["FAIRTENDER_DEMO_ESCROW_WINDOW_SECONDS"])
        if not 60<=window<=2592000: raise ValueError
    except (KeyError,ValueError): raise HTTPException(503,"DEMO escrow window not configured.") from None
    return int(c.awarded_at.timestamp()*1000)+window*1000


def anchor_snapshot(a):
    return dict(network=a.network,status="CONFIRMED",kind=a.kind,commitment=a.commitment,
                cardano_tx_id=a.cardano_tx_id,confirmations=a.confirmations,block_height=a.block_height)


def load_snapshot(db,context,c,deadline=None):
    evaluation=read_evaluation(db,context,c.tender_id)
    require(evaluation["status"]=="COMPLETED" and evaluation["evaluation_id"]==c.evaluation_id
            and evaluation["winner_quotation_id"]==c.quotation_id and evaluation["winner_supplier_organization_id"]==c.supplier_organization_id)
    q=one(db,Quotation,Quotation.id==c.quotation_id,Quotation.tender_id==c.tender_id)
    require(q.total_price_minor==c.contract_value_minor and q.status=="accepted")
    demo=demo_record(db,c)
    rule=anchor_for(db,c.tender_id,"rule"); frozen=anchor_for(db,c.tender_id,"frozen")
    require(rule.commitment==evaluation["rule_commitment"] and frozen.commitment==evaluation["frozen_bid_set"]
            and rule.cardano_tx_id!=frozen.cardano_tx_id)
    return dict(mode="DEMO",tender_id=str(c.tender_id),winner_id=str(c.quotation_id),
        buyer_organization_id=str(c.buyer_organization_id),supplier_organization_id=str(c.supplier_organization_id),
        demo_verification_id=str(demo.id),rule_commitment=rule.commitment,frozen_bid_set=frozen.commitment,
        rule_anchor=anchor_snapshot(rule),frozen_anchor=anchor_snapshot(frozen),
        deadline_ms=configured_deadline(c) if deadline is None else deadline)


def snapshot_matches(a,b):
    if set(a)!=set(b): return False
    for key in a:
        if key in ("rule_anchor","frozen_anchor"):
            if {k:v for k,v in a[key].items() if k!="confirmations"}!={k:v for k,v in b[key].items() if k!="confirmations"}: return False
            if type(a[key].get("confirmations")) is not int or a[key]["confirmations"]<2: return False
        elif a[key]!=b[key]: return False
    return True


def lock_rows(db,c):
    es=all_rows(db,EscrowTransaction,EscrowTransaction.contract_id==c.id)
    ops=all_rows(db,BlockchainOperation,BlockchainOperation.contract_id==c.id,BlockchainOperation.operation_type=="lock")
    require(len(es)==len(ops) and len(es)<=1,"Escrow lock evidence inconsistent.")
    return (es[0],ops[0]) if es else (None,None)


def stored_request(db,c,e,op):
    row=one(db,AuditLog,AuditLog.contract_id==c.id,AuditLog.event_type=="ESCROW_SIGNED_REQUEST_PREPARED")
    d=row.event_details
    try: req=EscrowLockRequest.model_validate(d["signed_request"])
    except (ValueError,TypeError,KeyError): raise HTTPException(409,"Stored signed request inconsistent.") from None
    p=req.authorization.payload
    require(row.outcome=="pending" and d.get("operation_id")==str(op.id) and d.get("fingerprint")==fingerprint(req)==op.request_digest
        and op.idempotency_key==f"lock:{c.tender_id}" and op.tender_id==c.tender_id and op.contract_id==c.id and op.anchor_id is None
        and e.tender_id==c.tender_id and e.winner_id==str(c.quotation_id) and p.tender_id==str(c.tender_id) and p.winner_id==e.winner_id
        and e.authorization_mode==p.mode=="DEMO" and e.verification_proof_id is None and e.network=="preprod"
        and p.rule_commitment==e.rule_commitment and p.frozen_bid_set==e.frozen_bid_set and p.proof_ref==e.proof_ref
        and p.proof_ref=="demo:"+str(d.get("demo_verification_id"))
        and p.buyer_address==e.buyer_address and p.supplier_address==e.supplier_address and p.coordinator_address==e.coordinator_address
        and p.amount_lovelace==e.amount_lovelace==5000000 and p.deadline_ms==e.deadline_ms and p.expires_ms==e.expires_ms
        and req.rule_tx==e.rule_tx and req.frozen_tx==e.frozen_tx)
    return req


def completed_lock(db,c,e,op,request):
    row=one(db,AuditLog,AuditLog.contract_id==c.id,AuditLog.event_type=="ESCROW_LOCK_VERIFIED",AuditLog.outcome=="success")
    try: r=EscrowLockReceipt.model_validate(row.event_details["receipt"])
    except (ValueError,TypeError,KeyError): raise HTTPException(409,"Stored escrow receipt invalid.") from None
    require(op.state=="COMPLETED" and op.attempt_count==1 and op.completed_at is not None and op.error_code is None
        and op.cardano_tx_id==op.reported_tx_id==r.escrow_tx_id==e.escrow_tx_id
        and r.terms==request.authorization.payload and r.escrow_output_index==e.escrow_output_index
        and r.datum_hash==e.datum_hash and r.script_address==e.script_address and r.escrow_explorer==e.escrow_explorer
        and e.confirmations>=2 and e.locked_at is not None and op.last_attempt_at is not None
        and e.escrow_status in ("LOCKED","RELEASED","REFUNDED","SPENT_UNVERIFIED"))
    return r


def settlement_rows(db,c):
    rows=all_rows(db,BlockchainOperation,BlockchainOperation.contract_id==c.id,
                  BlockchainOperation.operation_type.in_(["release","refund"]))
    require(len(rows)<=1,"Conflicting escrow settlement operations.")
    return rows[0] if rows else None


def get_escrow(db,context,contract_id):
    c=contract_access(db,context,contract_id)
    ev=one(db,Evaluation,Evaluation.id==c.evaluation_id)
    e,op=lock_rows(db,c)
    ready=(os.environ.get("FAIRTENDER_DEMO_ESCROW_ENABLED")=="1" and context.role=="buyer"
           and os.environ.get("FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION")==RULE_PAYLOAD_VERSION
           and os.environ.get("FAIRTENDER_APPROVED_BID_PAYLOAD_VERSION")==BID_PAYLOAD_VERSION)
    view=dict(contract_id=c.id,tender_id=c.tender_id,winner_quotation_id=c.quotation_id,authorization_mode=c.authorization_mode,
              rule_commitment=ev.rule_commitment,frozen_bid_set=ev.frozen_bid_set,amount_lovelace=5000000,
              can_lock=ready and e is None and c.status=="awarded" and os.environ.get("FAIRTENDER_RUNTIME_SIGNING_ENABLED")=="1")
    if e is None: return view
    req=stored_request(db,c,e,op)
    settle=settlement_rows(db,c)
    if op.state=="COMPLETED": completed_lock(db,c,e,op,req)
    if e.escrow_status in ("RELEASED","REFUNDED"):
        require(settle is not None and settle.state=="COMPLETED" and settle.cardano_tx_id==settle.reported_tx_id==e.settlement_tx_id
                and settle.operation_type==("release" if e.escrow_status=="RELEASED" else "refund"))
    state=(settle or op).state
    view.update(escrow_id=e.id,proof_ref=e.proof_ref,operation_state=state,can_lock=ready and op.state=="PENDING" and op.attempt_count==0 and e.expires_ms>now_ms())
    for key in ("network","escrow_status","escrow_tx_id","escrow_output_index","script_address","confirmations","escrow_explorer",
                "settlement_tx_id","settlement_explorer","deadline_ms","locked_at","settled_at","last_verified_at"):
        view[key]=getattr(e,key)
    view["can_release"]=ready and e.escrow_status=="LOCKED" and settle is None and c.status=="delivery_accepted" and now_ms()+12000<e.deadline_ms
    view["can_refund"]=ready and e.escrow_status=="LOCKED" and settle is None and c.status in ("awarded","in_delivery","disputed") and now_ms()>=e.deadline_ms+3000
    return view


def validate_saved_snapshot(req,snapshot):
    p=req.authorization.payload
    mapping=dict(network="preprod",buyer_organization_id=snapshot["buyer_organization_id"],
        supplier_organization_id=snapshot["supplier_organization_id"],buyer_address=p.buyer_address,
        supplier_address=p.supplier_address,coordinator_address=p.coordinator_address)
    validate_signed_request(req,snapshot,mapping)


def read_lock(db,context,contract_id):
    c=contract_access(db,context,contract_id,lock=True,role="buyer")
    e,op=lock_rows(db,c)
    if e is None:
        require(c.status=="awarded"); return load_snapshot(db,context,c),None,"NEW",None
    req=stored_request(db,c,e,op)
    if op.state=="COMPLETED":
        completed_lock(db,c,e,op,req); return None,req,"COMPLETED",op.cardano_tx_id
    require(e.escrow_status=="PENDING" and op.error_code is None and op.cardano_tx_id is None and op.completed_at is None)
    snapshot=load_snapshot(db,context,c,e.deadline_ms)
    validate_saved_snapshot(req,snapshot)
    if op.state=="PENDING": require(op.attempt_count==0 and op.last_attempt_at is None and op.reported_tx_id is None)
    elif op.state=="RECONCILIATION_REQUIRED": require(op.attempt_count==1 and op.last_attempt_at is not None and (op.reported_tx_id is None or is_hash(op.reported_tx_id)))
    else: require(False,"Escrow lock requires review.")
    return snapshot,req,op.state,op.reported_tx_id


def prepare_lock(db,context,contract_id,snapshot,request):
    try:
        escrow_gate(); c=contract_access(db,context,contract_id,lock=True,role="buyer")
        e,op=lock_rows(db,c); require(e is None and c.status=="awarded","Escrow already prepared.")
        current=load_snapshot(db,context,c); require(snapshot_matches(snapshot,current))
        _,_,_,mapping=trusted_config()
        validate_signed_request(request,snapshot,mapping)
        p=request.authorization.payload; require(now_ms()<p.expires_ms<=min(now_ms()+300000,p.deadline_ms))
        digest=fingerprint(request); opid=uuid4()
        e=EscrowTransaction(id=uuid4(),tender_id=c.tender_id,contract_id=c.id,winner_id=p.winner_id,
            rule_commitment=p.rule_commitment,frozen_bid_set=p.frozen_bid_set,rule_tx=request.rule_tx,frozen_tx=request.frozen_tx,
            proof_ref=p.proof_ref,buyer_address=p.buyer_address,supplier_address=p.supplier_address,coordinator_address=p.coordinator_address,
            amount_lovelace=p.amount_lovelace,deadline_ms=p.deadline_ms,expires_ms=p.expires_ms,authorization_mode="DEMO",network="preprod",escrow_status="PENDING")
        op=BlockchainOperation(id=opid,tender_id=c.tender_id,contract_id=c.id,operation_type="lock",
            idempotency_key=f"lock:{c.tender_id}",request_digest=digest,state="PENDING",attempt_count=0)
        db.add_all([e,op]); db.flush()
        event(db,context,c,"ESCROW_SIGNED_REQUEST_PREPARED",dict(operation_id=str(opid),fingerprint=digest,
            demo_verification_id=snapshot["demo_verification_id"],signed_request=request.model_dump(mode="json")),outcome="pending")
        db.flush(); db.commit()
    except Exception: db.rollback(); raise


def claim_lock(db,context,contract_id,expected):
    try:
        escrow_gate(); c=contract_access(db,context,contract_id,lock=True,role="buyer")
        snapshot,req,state,_=read_lock(db,context,contract_id)
        require(req==expected and state=="PENDING" and now_ms()<req.authorization.payload.expires_ms,"Lock authorization expired or already claimed.")
        e,op=lock_rows(db,c); op.state="RECONCILIATION_REQUIRED"; op.attempt_count=1; op.last_attempt_at=datetime.now(timezone.utc)
        event(db,context,c,"ESCROW_LOCK_CLAIMED",dict(operation_id=str(op.id)),outcome="pending"); db.commit()
    except Exception: db.rollback(); raise


def record_lock(db,context,contract_id,request,receipt,*,final=False,status=None):
    try:
        escrow_gate(); c=contract_access(db,context,contract_id,lock=True,role="buyer")
        e,op=lock_rows(db,c); require(e is not None and stored_request(db,c,e,op)==request and op.state=="RECONCILIATION_REQUIRED"
            and op.attempt_count==1 and receipt.terms==request.authorization.payload
            and op.reported_tx_id in (None,receipt.escrow_tx_id) and receipt.confirmations<=2147483647
            and receipt.escrow_output_index<=2147483647)
        op.reported_tx_id=receipt.escrow_tx_id
        if final:
            require(status.status=="LOCKED" and status.escrow_tx_id==receipt.escrow_tx_id and status.escrow_output_index==receipt.escrow_output_index
                    and status.amount_lovelace==receipt.amount_lovelace and 2<=status.confirmations<=2147483647,
                    "Independent escrow status does not confirm locked output.")
            now=datetime.now(timezone.utc); e.escrow_status="LOCKED"; e.escrow_tx_id=receipt.escrow_tx_id
            e.escrow_output_index=receipt.escrow_output_index; e.datum_hash=receipt.datum_hash; e.script_address=receipt.script_address
            e.escrow_explorer=receipt.escrow_explorer; e.confirmations=status.confirmations; e.locked_at=now; e.last_verified_at=now
            op.state="COMPLETED"; op.cardano_tx_id=receipt.escrow_tx_id; op.completed_at=now
            event(db,context,c,"ESCROW_LOCK_VERIFIED",dict(receipt=receipt.model_dump(mode="json")))
        else: event(db,context,c,"ESCROW_LOCK_REPORTED",dict(cardano_tx_id=receipt.escrow_tx_id),outcome="pending")
        db.flush(); db.commit()
    except Exception: db.rollback(); raise


async def phase(fn,*args,**kwargs): return await asyncio.to_thread(run_database_phase,fn,*args,**kwargs)


async def execute_lock(context,contract_id):
    escrow_gate(); snapshot,req,state,reported=await phase(read_lock,context,contract_id)
    if state=="COMPLETED": return await phase(get_escrow,context,contract_id)
    try: cfg=CardanoConfig.from_env()
    except ValueError: raise HTTPException(503,"Cardano configuration unavailable.") from None
    async with CardanoClient(cfg) as cardano:
        if state in ("NEW","PENDING"):
            health=await cardano.health()
            if health.busy: raise HTTPException(503,"Cardano is busy.")
        if state=="NEW":
            for key in ("rule_anchor","frozen_anchor"):
                a=snapshot[key]; r=await cardano.verify_anchor(tx_hash=a["cardano_tx_id"],kind=a["kind"],digest=a["commitment"])
                require(r.cardano_tx_id==a["cardano_tx_id"] and r.kind==a["kind"] and r.commitment==a["commitment"] and r.network=="preprod")
                snapshot[key]={k:r.model_dump()[k] for k in a}
            req=await asyncio.to_thread(invoke_runtime_signer,snapshot)
            await phase(prepare_lock,context,contract_id,snapshot,req); state="PENDING"
        if state=="PENDING": await phase(claim_lock,context,contract_id,req)
        else:
            journal=await cardano.get_escrow_operation(req.authorization.payload.tender_id)
            require(journal.state=="COMPLETED" and is_hash(journal.cardano_tx_id) and journal.reported_tx_id in (None,journal.cardano_tx_id)
                    and reported in (None,journal.cardano_tx_id),"Uncertain escrow lock requires reconciliation; no resubmission.")
            reported=journal.cardano_tx_id
            # Only a journal-confirmed completed operation permits identical cached replay.
        receipt=await cardano.lock_escrow(req.authorization,req.rule_tx,req.frozen_tx)
        require(reported in (None,receipt.escrow_tx_id),"Escrow journal and receipt mismatch.")
        await phase(record_lock,context,contract_id,req,receipt)
        status=await cardano.get_escrow_status(req.authorization.payload.tender_id,expected_lock=receipt)
        await phase(record_lock,context,contract_id,req,receipt,final=True,status=status)
    return await phase(get_escrow,context,contract_id)


def settlement_context(db,context,contract_id,action):
    c=contract_access(db,context,contract_id,lock=True,role="buyer"); e,op=lock_rows(db,c)
    require(e is not None,"No confirmed escrow.")
    req=stored_request(db,c,e,op); receipt=completed_lock(db,c,e,op,req); existing=settlement_rows(db,c)
    validate_saved_snapshot(req,load_snapshot(db,context,c,e.deadline_ms))
    if existing:
        require(existing.operation_type==action and existing.tender_id==c.tender_id and existing.anchor_id is None
                and existing.idempotency_key==f"settle:{receipt.escrow_tx_id}:{receipt.escrow_output_index}"
                and existing.request_digest==settlement_digest(action,c.tender_id,receipt)
                and existing.attempt_count==1 and existing.last_attempt_at is not None)
        if existing.state=="COMPLETED":
            require(e.escrow_status==("RELEASED" if action=="release" else "REFUNDED") and existing.cardano_tx_id==existing.reported_tx_id==e.settlement_tx_id
                    and c.status==("completed" if action=="release" else "cancelled"))
            return receipt,"COMPLETED",existing.reported_tx_id
        require(existing.state=="RECONCILIATION_REQUIRED" and existing.cardano_tx_id is None and existing.completed_at is None and existing.error_code is None)
        return receipt,"RECONCILIATION_REQUIRED",existing.reported_tx_id
    require(e.escrow_status=="LOCKED")
    if action=="release":
        require(c.status=="delivery_accepted" and now_ms()+12000<e.deadline_ms,"Release prerequisites not met.")
        d=one(db,Delivery,Delivery.contract_id==c.id,Delivery.status=="accepted")
        one(db,DeliveryInspection,DeliveryInspection.delivery_id==d.id,DeliveryInspection.decision=="accepted")
    else: require(action=="refund" and c.status in ("awarded","in_delivery","disputed") and now_ms()>=e.deadline_ms+3000,"Refund prerequisites not met.")
    return receipt,"NEW",None


def settlement_digest(action,tender_id,receipt):
    return sha256(canonical(dict(action=action,tender_id=str(tender_id),escrow_tx_id=receipt.escrow_tx_id,
                                 escrow_output_index=receipt.escrow_output_index)).encode("utf-8"))


def claim_settlement(db,context,contract_id,action,expected):
    try:
        escrow_gate(); c=contract_access(db,context,contract_id,lock=True,role="buyer")
        receipt,state,_=settlement_context(db,context,contract_id,action); require(receipt==expected and state=="NEW")
        op=BlockchainOperation(id=uuid4(),tender_id=c.tender_id,contract_id=c.id,operation_type=action,
            idempotency_key=f"settle:{receipt.escrow_tx_id}:{receipt.escrow_output_index}",request_digest=settlement_digest(action,c.tender_id,receipt),
            state="RECONCILIATION_REQUIRED",attempt_count=1,last_attempt_at=datetime.now(timezone.utc))
        db.add(op); event(db,context,c,"ESCROW_SETTLEMENT_CLAIMED",dict(action=action,operation_id=str(op.id)),outcome="pending")
        db.flush(); db.commit()
    except Exception: db.rollback(); raise


def record_settlement(db,context,contract_id,action,expected,status,*,final=False):
    try:
        escrow_gate(); c=contract_access(db,context,contract_id,lock=True,role="buyer")
        receipt,state,reported=settlement_context(db,context,contract_id,action)
        require(receipt==expected and state=="RECONCILIATION_REQUIRED" and status.status==("RELEASED" if action=="release" else "REFUNDED")
                and status.escrow_tx_id==receipt.escrow_tx_id and status.escrow_output_index==receipt.escrow_output_index
                and status.amount_lovelace==receipt.amount_lovelace and 2<=status.confirmations<=2147483647
                and status.recipient==(receipt.terms.supplier_address if action=="release" else receipt.terms.buyer_address)
                and is_hash(status.settlement_tx_id) and reported in (None,status.settlement_tx_id),"Settlement evidence mismatch.")
        op=settlement_rows(db,c); op.reported_tx_id=status.settlement_tx_id
        if final:
            e,_=lock_rows(db,c); now=datetime.now(timezone.utc)
            e.escrow_status=status.status; e.settlement_tx_id=status.settlement_tx_id; e.settlement_explorer=status.settlement_explorer
            e.confirmations=status.confirmations; e.settled_at=now; e.last_verified_at=now
            op.state="COMPLETED"; op.cardano_tx_id=status.settlement_tx_id; op.completed_at=now
            c.status="completed" if action=="release" else "cancelled"
            event(db,context,c,"ESCROW_SETTLEMENT_VERIFIED",dict(action=action,cardano_tx_id=status.settlement_tx_id))
        else: event(db,context,c,"ESCROW_SETTLEMENT_REPORTED",dict(action=action,cardano_tx_id=status.settlement_tx_id),outcome="pending")
        db.flush(); db.commit()
    except Exception: db.rollback(); raise


async def execute_settlement(context,contract_id,action):
    escrow_gate(); receipt,state,reported=await phase(settlement_context,context,contract_id,action)
    if state=="COMPLETED": return await phase(get_escrow,context,contract_id)
    try: cfg=CardanoConfig.from_env()
    except ValueError: raise HTTPException(503,"Cardano configuration unavailable.") from None
    tender_id=receipt.terms.tender_id
    async with CardanoClient(cfg) as cardano:
        current=await cardano.get_escrow_status(tender_id,expected_lock=receipt)
        if state=="NEW":
            require(current.status=="LOCKED","Escrow is not currently locked.")
            await phase(claim_settlement,context,contract_id,action,receipt)
            method=cardano.release_escrow if action=="release" else cardano.refund_escrow
            result=await method(tender_id,expected_lock=receipt)
            await phase(record_settlement,context,contract_id,action,receipt,result)
            current=await cardano.get_escrow_status(tender_id,expected_lock=receipt)
        # Existing uncertain operation: only read and reconcile, never submit again.
        require(current.status==("RELEASED" if action=="release" else "REFUNDED") and reported in (None,current.settlement_tx_id),
                "Settlement requires reconciliation; no resubmission.")
        await phase(record_settlement,context,contract_id,action,receipt,current,final=True)
    return await phase(get_escrow,context,contract_id)
