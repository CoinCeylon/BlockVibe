"""Called only by the existing rollback-only PostgreSQL integration fixture."""
import base64
import os
from unittest.mock import patch
from uuid import uuid4
from app.models import TenderItem,Evaluation,EvaluationResult,AuditLog,BlockchainOperation,Contract
from app.core.authorization import OrganizationContext
from app.services import evaluation_service as ev, demo_lifecycle as demo, escrow_service as es, midnight_service as mid
from app.schemas.lifecycle import AwardRequest,DeliveryRequest,InspectionRequest
from app.integrations.cardano import EscrowLockRequest,EscrowLockReceipt
from app.integrations.cardano.escrow_schemas import EscrowStatus
from app.services.evaluation_engine import local_date
from app.services.runtime_signer import fingerprint


def run_lifecycle_checks(db,buyer,supplier,tender_id,quote_id,frozen,expire_only,verify,expect_http_error):
    if expire_only:
        result=ev.read_evaluation(db,buyer,tender_id)
        verify("NO_BIDS produces no evaluation or winner",result["status"]=="NO_BIDS" and result["winner_quotation_id"] is None and result["evaluation_id"] is None)
        verify("Empty tender requires no Midnight proof",mid.read_verification(db,buyer,tender_id)["status"]=="NOT_APPLICABLE")
        return
    verify("Evaluation not started after verified closure",ev.read_evaluation(db,buyer,tender_id)["status"]=="NOT_STARTED")
    result=ev.evaluate_tender(db,buyer,tender_id,frozen.commitment)
    verify("Committed evaluation and winner persisted",result["status"]=="COMPLETED" and result["winner_quotation_id"]==quote_id
           and result["winner_supplier_organization_id"]==supplier.organization_id and result["results"][0]["rank"]==1
           and result["results"][0]["total_price_minor"]==580000)
    verify("Evaluation idempotent",ev.evaluate_tender(db,buyer,tender_id,frozen.commitment)["evaluation_id"]==result["evaluation_id"])
    expect_http_error(409,lambda:ev.evaluate_tender(db,buyer,tender_id,"f"*64))
    verify("Stale frozen commitment rejected",ev.read_evaluation(db,buyer,tender_id)["evaluation_id"]==result["evaluation_id"])
    proof=mid.read_verification(db,buyer,tender_id)
    verify("No simulated Midnight verification",proof["status"]=="NOT_STARTED" and proof["winner_quotation_id"] is None)
    with patch.dict(os.environ,{"FAIRTENDER_DEMO_AWARD_ENABLED":"1","FAIRTENDER_DEMO_ESCROW_ENABLED":"1","FAIRTENDER_DEMO_ESCROW_WINDOW_SECONDS":"86400"}):
        award=AwardRequest(expected_evaluation_id=result["evaluation_id"],expected_winner_quotation_id=quote_id)
        contract=demo.award_contract(db,buyer,tender_id,award);cid=contract["contract_id"]
        verify("Authoritative DEMO contract awarded",contract["quotation_id"]==quote_id and contract["contract_value_minor"]==580000
               and contract["authorization_mode"]=="DEMO" and contract["status"]=="awarded")
        c=db.get(Contract,cid);record=demo.demo_record(db,c)
        verify("Separate immutable DEMO authorization record",record.event_details["winner_id"]==str(quote_id)
               and record.event_details["frozen_bid_set"]==frozen.commitment and record.event_details["authorization_source"]=="DEMO_BACKEND_POLICY")
        expect_http_error(409,lambda:demo.award_contract(db,buyer,tender_id,award.model_copy(update={"expected_winner_quotation_id":uuid4()})))
        verify("Manual winner override blocked",demo.tender_contract(db,buyer,tender_id)["quotation_id"]==quote_id)
        snapshot,_,state,_=es.read_lock(db,buyer,cid);assert state=="NEW"
        mapping=dict(network="preprod",buyer_organization_id=str(buyer.organization_id),supplier_organization_id=str(supplier.organization_id),
            buyer_address="addr_test1"+"q"*56,supplier_address="addr_test1"+"p"*56,coordinator_address="addr_test1"+"r"*56)
        p=dict(mode="DEMO",tender_id=str(tender_id),winner_id=str(quote_id),rule_commitment=snapshot["rule_commitment"],
               frozen_bid_set=snapshot["frozen_bid_set"],proof_ref="demo:"+snapshot["demo_verification_id"],
               buyer_address=mapping["buyer_address"],supplier_address=mapping["supplier_address"],coordinator_address=mapping["coordinator_address"],
               amount_lovelace=5000000,deadline_ms=snapshot["deadline_ms"],expires_ms=es.now_ms()+300000)
        # SYNTHETIC SIGNATURE: only for rollback testing; never submitted or cryptographically verified.
        req=EscrowLockRequest.model_validate(dict(authorization=dict(payload=p,signature=base64.b64encode(bytes(64)).decode()),
                rule_tx=snapshot["rule_anchor"]["cardano_tx_id"],frozen_tx=snapshot["frozen_anchor"]["cardano_tx_id"]))
        with patch.object(es,"trusted_config",return_value=(None,None,{},mapping)):
            es.prepare_lock(db,buyer,cid,snapshot,req)
        stored=es.read_lock(db,buyer,cid)
        op=ev.one(db,BlockchainOperation,BlockchainOperation.contract_id==cid,BlockchainOperation.operation_type=="lock")
        verify("Complete signed request and fingerprint persisted atomically",stored[1]==req and stored[2]=="PENDING" and op.request_digest==fingerprint(req))
        es.claim_lock(db,buyer,cid,req)
        expect_http_error(409,lambda:es.claim_lock(db,buyer,cid,req))
        verify("Escrow lock intent protected from duplicate claim",es.read_lock(db,buyer,cid)[2]=="RECONCILIATION_REQUIRED")
        locktx="9"*64;explorer="https://preprod.cardanoscan.io/transaction/"+locktx
        receipt=EscrowLockReceipt.model_validate(dict(network="preprod",status="LOCKED",authorization_mode="DEMO",escrow_tx_id=locktx,
            escrow_output_index=0,datum_hash="7"*64,script_address="addr_test1"+"z"*56,amount_lovelace=5000000,
            terms=req.authorization.payload.model_dump(),escrow_explorer=explorer,confirmations=2))
        lockstatus=EscrowStatus(network="preprod",status="LOCKED",escrow_tx_id=locktx,escrow_output_index=0,
                               amount_lovelace=5000000,escrow_explorer=explorer,confirmations=2)
        es.record_lock(db,buyer,cid,req,receipt);es.record_lock(db,buyer,cid,req,receipt,final=True,status=lockstatus)
        view=es.get_escrow(db,buyer,cid)
        verify("Synthetic independently confirmed lock persisted",view["escrow_status"]=="LOCKED" and view["operation_state"]=="COMPLETED" and view["amount_lovelace"]==5000000)
        expect_http_error(409,lambda:es.settlement_context(db,buyer,cid,"release"))
        verify("Release blocked before accepted delivery",es.get_escrow(db,buyer,cid)["can_release"] is False)
        items=ev.all_rows(db,TenderItem,TenderItem.tender_id==tender_id)
        delivery=demo.submit_delivery(db,supplier,cid,DeliveryRequest(delivery_reference="DEL-"+uuid4().hex,
            delivery_date=local_date(contract["awarded_at"]),delivered_items=[dict(tender_item_id=i.id,quantity=i.quantity) for i in items]))
        verify("Winning supplier full delivery persisted",delivery["status"]=="submitted" and demo.tender_contract(db,buyer,tender_id)["status"]=="in_delivery")
        inspection=demo.inspect_delivery(db,buyer,delivery["delivery_id"],InspectionRequest(decision="accepted",
            inspection_results=[dict(tender_item_id=i.id,quantity_accepted=i.quantity,passed=True) for i in items]))
        verify("Inspection accepted without automatic settlement",inspection["contract_status"]=="delivery_accepted" and es.get_escrow(db,buyer,cid)["escrow_status"]=="LOCKED")
        es.claim_settlement(db,buyer,cid,"release",receipt)
        expect_http_error(409,lambda:es.claim_settlement(db,buyer,cid,"release",receipt))
        verify("Settlement claim prevents duplicate submission",es.settlement_context(db,buyer,cid,"release")[1]=="RECONCILIATION_REQUIRED")
        tx="8"*64
        settlement=EscrowStatus(network="preprod",status="RELEASED",escrow_tx_id=locktx,escrow_output_index=0,amount_lovelace=5000000,
            escrow_explorer=explorer,confirmations=2,settlement_tx_id=tx,settlement_explorer="https://preprod.cardanoscan.io/transaction/"+tx,
            recipient=p["supplier_address"],fees_lovelace=200000)
        es.record_settlement(db,buyer,cid,"release",receipt,settlement);es.record_settlement(db,buyer,cid,"release",receipt,settlement,final=True)
        verify("Synthetic verified settlement and contract completion atomic",es.get_escrow(db,buyer,cid)["escrow_status"]=="RELEASED"
               and demo.tender_contract(db,buyer,tender_id)["status"]=="completed")
        auditor=OrganizationContext(buyer.user_id,buyer.organization_id,buyer.organization_name,buyer.organization_type,"auditor")
        audit=demo.auditor_events(db,auditor,tender_id,100,0)
        verify("Auditor never exposes signed request or private payload",any(r["event_type"]=="ESCROW_SIGNED_REQUEST_PREPARED" for r in audit["items"])
               and all(r["event_details"]=={} for r in audit["items"]))
