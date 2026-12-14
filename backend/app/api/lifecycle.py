"""Buyer/supplier/auditor lifecycle endpoints; live execution is opt-in only."""
import asyncio
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.core.authorization import OrganizationContext, require_buyer, require_supplier, require_auditor, require_roles
from app.core.database import get_db
from app.models import Delivery, DeliveryInspection
from app.schemas.lifecycle import (EvaluateRequest, EvaluationResponse, VerificationRequest, VerificationResponse, AwardRequest,
    ContractResponse, AcknowledgeRequest, EscrowResponse, DeliveryRequest, DeliveryResponse, InspectionRequest, InspectionResponse)
from app.services import evaluation_service as evaluation, demo_lifecycle as demo, escrow_service as escrow, midnight_service as midnight
from app.integrations.cardano import CardanoError

router=APIRouter(prefix="/api/v1",tags=["Procurement lifecycle"])
reader=require_roles("buyer","supplier","auditor")


def output(response,fn,*args,**kwargs):
    response.headers["Cache-Control"]="no-store"
    try: return fn(*args,**kwargs)
    except HTTPException as exc:
        exc.headers={**(exc.headers or {}),"Cache-Control":"no-store"}; raise
    except IntegrityError:
        raise HTTPException(409,"Conflicting procurement record.",headers={"Cache-Control":"no-store"}) from None
    except (KeyError,ValueError,TypeError,AttributeError,RecursionError):
        raise HTTPException(409,"Procurement evidence requires review.",headers={"Cache-Control":"no-store"}) from None


def external(response,db,context,contract_id,fn,*args):
    response.headers["Cache-Control"]="no-store"
    try: demo.contract_access(db,context,contract_id,role="buyer")
    finally: db.close()
    try: return asyncio.run(fn(context,contract_id,*args))
    except CardanoError as exc:
        raise HTTPException(409 if exc.requires_reconciliation else 503,
            "Escrow operation requires reconciliation; refresh status." if exc.requires_reconciliation else "Cardano operation unavailable; refresh status.",
            headers={"Cache-Control":"no-store"}) from None
    except HTTPException as exc:
        exc.headers={**(exc.headers or {}),"Cache-Control":"no-store"};raise

@router.get("/tenders/{tender_id}/evaluation",response_model=EvaluationResponse)
def get_evaluation(tender_id:UUID,response:Response,context:OrganizationContext=Depends(require_buyer),db:Session=Depends(get_db)):
    return output(response,evaluation.read_evaluation,db,context,tender_id)

@router.post("/tenders/{tender_id}/evaluate",response_model=EvaluationResponse)
def evaluate(tender_id:UUID,request:EvaluateRequest,response:Response,context:OrganizationContext=Depends(require_buyer),db:Session=Depends(get_db)):
    return output(response,evaluation.evaluate_tender,db,context,tender_id,request.expected_frozen_bid_set)

@router.get("/tenders/{tender_id}/verification",response_model=VerificationResponse)
def get_verification(tender_id:UUID,response:Response,context:OrganizationContext=Depends(require_buyer),db:Session=Depends(get_db)):
    return output(response,midnight.read_verification,db,context,tender_id)

@router.post("/tenders/{tender_id}/verification",response_model=VerificationResponse)
def verify(tender_id:UUID,request:VerificationRequest,response:Response,context:OrganizationContext=Depends(require_buyer),db:Session=Depends(get_db)):
    response.headers["Cache-Control"]="no-store"
    try: demo.buyer_tender(db,context,tender_id)
    finally: db.close()
    return output(response,lambda:asyncio.run(midnight.execute_verification(context,tender_id,request.expected_evaluation_id,request.expected_frozen_bid_set)))

@router.post("/tenders/{tender_id}/award",response_model=ContractResponse)
def award(tender_id:UUID,request:AwardRequest,response:Response,context:OrganizationContext=Depends(require_buyer),db:Session=Depends(get_db)):
    return output(response,demo.award_contract,db,context,tender_id,request)

@router.get("/tenders/{tender_id}/contract",response_model=ContractResponse)
def tender_contract(tender_id:UUID,response:Response,context:OrganizationContext=Depends(reader),db:Session=Depends(get_db)):
    return output(response,demo.tender_contract,db,context,tender_id)

@router.get("/contracts/{contract_id}",response_model=ContractResponse)
def contract(contract_id:UUID,response:Response,context:OrganizationContext=Depends(reader),db:Session=Depends(get_db)):
    return output(response,lambda:demo.contract_view(demo.contract_access(db,context,contract_id)))

@router.get("/contracts/{contract_id}/escrow",response_model=EscrowResponse)
def escrow_status(contract_id:UUID,response:Response,context:OrganizationContext=Depends(reader),db:Session=Depends(get_db)):
    return output(response,escrow.get_escrow,db,context,contract_id)

@router.post("/contracts/{contract_id}/escrow/lock",response_model=EscrowResponse)
def escrow_lock(contract_id:UUID,request:AcknowledgeRequest,response:Response,context:OrganizationContext=Depends(require_buyer),db:Session=Depends(get_db)):
    return external(response,db,context,contract_id,escrow.execute_lock)

@router.post("/contracts/{contract_id}/escrow/release",response_model=EscrowResponse)
def escrow_release(contract_id:UUID,request:AcknowledgeRequest,response:Response,context:OrganizationContext=Depends(require_buyer),db:Session=Depends(get_db)):
    return external(response,db,context,contract_id,escrow.execute_settlement,"release")

@router.post("/contracts/{contract_id}/escrow/refund",response_model=EscrowResponse)
def escrow_refund(contract_id:UUID,request:AcknowledgeRequest,response:Response,context:OrganizationContext=Depends(require_buyer),db:Session=Depends(get_db)):
    return external(response,db,context,contract_id,escrow.execute_settlement,"refund")

@router.post("/contracts/{contract_id}/deliveries",response_model=DeliveryResponse)
def deliver(contract_id:UUID,request:DeliveryRequest,response:Response,context:OrganizationContext=Depends(require_supplier),db:Session=Depends(get_db)):
    return output(response,demo.submit_delivery,db,context,contract_id,request)

@router.get("/contracts/{contract_id}/deliveries",response_model=list[DeliveryResponse])
def deliveries(contract_id:UUID,response:Response,context:OrganizationContext=Depends(reader),db:Session=Depends(get_db)):
    def read():
        demo.contract_access(db,context,contract_id)
        return [demo.delivery_view(d) for d in evaluation.all_rows(db,Delivery,Delivery.contract_id==contract_id)]
    return output(response,read)

@router.post("/deliveries/{delivery_id}/inspect",response_model=InspectionResponse)
def inspect(delivery_id:UUID,request:InspectionRequest,response:Response,context:OrganizationContext=Depends(require_buyer),db:Session=Depends(get_db)):
    return output(response,demo.inspect_delivery,db,context,delivery_id,request)

@router.get("/deliveries/{delivery_id}/inspection",response_model=InspectionResponse)
def inspection(delivery_id:UUID,response:Response,context:OrganizationContext=Depends(reader),db:Session=Depends(get_db)):
    def read():
        d=db.get(Delivery,delivery_id)
        if d is None: raise HTTPException(404,"Delivery not found.")
        c=demo.contract_access(db,context,d.contract_id)
        rows=evaluation.all_rows(db,DeliveryInspection,DeliveryInspection.delivery_id==d.id)
        if not rows: raise HTTPException(404,"Inspection not found.")
        evaluation.require(len(rows)==1)
        return demo.inspection_view(c,rows[0])
    return output(response,read)

@router.get("/auditor/tenders/{tender_id}/records")
def auditor_records(tender_id:UUID,response:Response,context:OrganizationContext=Depends(require_auditor),db:Session=Depends(get_db)):
    return output(response,demo.auditor_records,db,context,tender_id)

@router.get("/auditor/tenders/{tender_id}/events")
def auditor_events(tender_id:UUID,response:Response,limit:int=Query(50,ge=1,le=100),offset:int=Query(0,ge=0),
    context:OrganizationContext=Depends(require_auditor),db:Session=Depends(get_db)):
    return output(response,demo.auditor_events,db,context,tender_id,limit,offset)
