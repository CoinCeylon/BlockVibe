"""Guarded internal Midnight integration for the proposed proof/v1 contract.
No proof is considered verified until independently checked against all expected inputs.
"""
import asyncio
import base64
import hashlib
import os
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import urlparse
from uuid import uuid4
import httpx
from fastapi import HTTPException
from app.core.commitments import canonical, sha256, is_hash, verify_commitment
from app.models import VerificationProof, AuditLog, BidCommitment, Quotation
from app.services.evaluation_service import read_evaluation, all_rows, one, require, anchor_for
from app.services.bid_submission import ensure_submission_enabled
from app.services.rule_payload import serialize_deadline
from app.services.publication_orchestrator import run_database_phase


def proof_config():
    ensure_submission_enabled()
    try:
        if os.environ.get("FAIRTENDER_MIDNIGHT_ENABLED")!="1": raise ValueError
        url=os.environ["MIDNIGHT_SERVICE_URL"].rstrip("/"); parsed=urlparse(url)
        if parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path: raise ValueError
        if parsed.scheme!="https" and not (parsed.scheme=="http" and parsed.hostname in ("localhost","127.0.0.1","::1")): raise ValueError
        if not parsed.hostname: raise ValueError
        token=os.environ["FAIRTENDER_MIDNIGHT_TOKEN"]; circuit=os.environ["FAIRTENDER_MIDNIGHT_APPROVED_CIRCUIT"]
        network=os.environ["FAIRTENDER_MIDNIGHT_NETWORK"]
        if not token or not circuit or not network or os.environ.get("FAIRTENDER_MIDNIGHT_FULL_BINDING_APPROVED")!=circuit: raise ValueError
        return url,token,circuit,network
    except (KeyError,ValueError): raise HTTPException(503,"Full-binding Midnight integration is not approved or configured.") from None


def attestation_preimage(payload): return canonical(["FairTender/eligibility/v1",payload]).encode("utf-8")


def build_payload(db,evaluation):
    bids=[]
    for result in evaluation["results"]:
        record=one(db,BidCommitment,BidCommitment.quotation_id==result["quotation_id"])
        require(verify_commitment("bid",record.payload,record.private_salt,record.commitment_hash))
        bids.append(dict(bid_id=str(result["quotation_id"]),bid_commitment=record.commitment_hash,eligible=result["is_eligible"]))
    bids.sort(key=lambda b:b["bid_id"].encode("utf-16-be"))
    require(1<=len(bids)<=5 and len({b["bid_id"] for b in bids})==len(bids))
    return dict(schema_version="FairTender/eligibility/v1",algorithm_version=evaluation["algorithm_version"],
        tender_id=str(evaluation["tender_id"]),rule_commitment=evaluation["rule_commitment"],frozen_bid_set=evaluation["frozen_bid_set"],
        evaluated_at=serialize_deadline(evaluation["evaluated_at"]),bids=bids)


def sign_attestation(payload):
    try:
        from cryptography.hazmat.primitives.serialization import load_pem_private_key, Encoding, PublicFormat
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
        path=Path(os.environ["FAIRTENDER_ELIGIBILITY_PRIVATE_KEY_PATH"])
        pin=os.environ["FAIRTENDER_ELIGIBILITY_PUBLIC_KEY_SHA256"]; key_id=os.environ["FAIRTENDER_ELIGIBILITY_KEY_ID"]
        if not path.is_absolute() or not 0<path.stat().st_size<=65536 or not is_hash(pin) or not key_id: raise ValueError
        # Reject a key path located inside the backend repository.
        root=Path.cwd().resolve(); resolved=path.resolve()
        if root in resolved.parents or root.parent in resolved.parents: raise ValueError
        key=load_pem_private_key(resolved.read_bytes(),password=None)
        if not isinstance(key,Ed25519PrivateKey): raise ValueError
        public=key.public_key(); der=public.public_bytes(Encoding.DER,PublicFormat.SubjectPublicKeyInfo)
        if hashlib.sha256(der).hexdigest()!=pin: raise ValueError
        message=attestation_preimage(payload); signature=key.sign(message); public.verify(signature,message)
        return dict(payload=payload,digest=sha256(message),signature=base64.b64encode(signature).decode("ascii"),key_id=key_id)
    except (ImportError,OSError,KeyError,ValueError,TypeError): raise HTTPException(503,"Eligibility attestation signer is not configured.") from None


def expected_inputs(evaluation,attestation):
    return dict(tender_id=str(evaluation["tender_id"]),rule_commitment=evaluation["rule_commitment"],
        frozen_bid_set=evaluation["frozen_bid_set"],eligibility_attestation_digest=attestation["digest"],
        bid_count=len(evaluation["results"]),selection_status="WINNER_SELECTED" if evaluation["winner_quotation_id"] else "NO_ELIGIBLE_BID",
        winner_id=str(evaluation["winner_quotation_id"]) if evaluation["winner_quotation_id"] else None)


def proof_rows(db,evaluation):
    if evaluation["evaluation_id"] is None: return []
    return all_rows(db,VerificationProof,VerificationProof.evaluation_id==evaluation["evaluation_id"])


def attestation_record(db,proof,evaluation):
    event=one(db,AuditLog,AuditLog.tender_id==evaluation["tender_id"],AuditLog.resource_id==proof.id,
              AuditLog.event_type=="MIDNIGHT_ATTESTATION_PREPARED")
    a=event.event_details["attestation"]
    require(set(a)=={"payload","digest","signature","key_id"} and canonical(a["payload"])==canonical(build_payload(db,evaluation))
            and a["digest"]==sha256(attestation_preimage(a["payload"])))
    return a


def read_verification(db,context,tender_id):
    ev=read_evaluation(db,context,tender_id)
    base=dict(verification_id=None,evaluation_id=ev["evaluation_id"],tender_id=tender_id,status="NOT_STARTED",verification_source="MIDNIGHT",
        proof_ref=None,rule_commitment=ev["rule_commitment"],frozen_bid_set=ev["frozen_bid_set"],eligibility_attestation_digest=None,
        winner_quotation_id=None,selection_status=None,bid_count=len(ev["results"]),circuit_version=None,network=None,midnight_tx_id=None,
        generated_at=None,verified_at=None,error_code=None)
    if ev["status"]=="NO_BIDS": return dict(base,status="NOT_APPLICABLE")
    rows=proof_rows(db,ev)
    if not rows: return base
    require(len(rows)==1 and ev["status"] in ("COMPLETED","NO_ELIGIBLE_BID"))
    p=rows[0]; a=attestation_record(db,p,ev); expected=expected_inputs(ev,a)
    require(p.rule_commitment==expected["rule_commitment"] and p.frozen_bid_set==expected["frozen_bid_set"])
    base.update(verification_id=p.id,status=p.status.upper(),proof_ref=p.proof_ref,eligibility_attestation_digest=a["digest"],
        circuit_version=p.circuit_version,network=p.network,midnight_tx_id=p.midnight_tx_id,generated_at=p.generated_at,error_code=p.error_code)
    if p.status=="verified":
        evidence=one(db,AuditLog,AuditLog.resource_id==p.id,AuditLog.event_type=="MIDNIGHT_PROOF_VERIFIED",AuditLog.outcome=="success")
        require(p.verified_at is not None and p.proof_ref and canonical(p.public_inputs)==canonical(expected)
            and evidence.event_details.get("proof_ref")==p.proof_ref and evidence.event_details.get("circuit_version")==p.circuit_version
            and evidence.event_details.get("attestation_digest")==a["digest"])
        base.update(winner_quotation_id=ev["winner_quotation_id"],selection_status=expected["selection_status"],verified_at=p.verified_at)
    return base


def private_witness(db,ev,a):
    rule=anchor_for(db,ev["tender_id"],"rule"); frozen=anchor_for(db,ev["tender_id"],"frozen")
    def anchor_payload(r,kind):
        require(verify_commitment(kind,r.payload,r.private_salt,r.commitment))
        return dict(payload=r.payload,salt=r.private_salt,commitment=r.commitment)
    bids=[]
    for entry in a["payload"]["bids"]:
        from uuid import UUID
        record=one(db,BidCommitment,BidCommitment.quotation_id==UUID(entry["bid_id"]))
        require(record.commitment_hash==entry["bid_commitment"] and verify_commitment("bid",record.payload,record.private_salt,record.commitment_hash))
        bids.append(dict(payload=record.payload,salt=record.private_salt,commitment=record.commitment_hash))
    return dict(schema_version="FairTender/proof/v1",tender_id=str(ev["tender_id"]),rule=anchor_payload(rule,"rule"),bids=bids,
        frozen=anchor_payload(frozen,"frozen"),eligibility_attestation=a,
        expected_winner_id=str(ev["winner_quotation_id"]) if ev["winner_quotation_id"] else None)


def proof_audit(db,context,ev,p,event,details,outcome):
    db.add(AuditLog(actor_id=context.user_id,actor_organization_id=context.organization_id,actor_role="buyer",tender_id=ev["tender_id"],
        event_type=event,resource_type="verification",resource_id=p.id,outcome=outcome,verification_source="midnight",event_details=details))


def prepare_verification(db,context,tender_id,evaluation_id,frozen_digest):
    try:
        ev=read_evaluation(db,context,tender_id)
        require(ev["status"] in ("COMPLETED","NO_ELIGIBLE_BID") and ev["evaluation_id"]==evaluation_id and ev["frozen_bid_set"]==frozen_digest)
        rows=proof_rows(db,ev)
        if rows:
            require(len(rows)==1); p=rows[0]; a=attestation_record(db,p,ev)
            if p.status=="verified": return "VERIFIED",None,None,None
            require(p.status=="generated" and p.proof_ref,"Existing proof generation requires review; no automatic regeneration.")
            return "GENERATED",p.id,p.proof_ref,expected_inputs(ev,a)
        proof_config(); a=sign_attestation(build_payload(db,ev)); expected=expected_inputs(ev,a)
        witness=private_witness(db,ev,a)
        p=VerificationProof(id=uuid4(),evaluation_id=evaluation_id,proof_type="winner_selection",rule_commitment=ev["rule_commitment"],
            frozen_bid_set=frozen_digest,status="pending")
        db.add(p);db.flush();proof_audit(db,context,ev,p,"MIDNIGHT_ATTESTATION_PREPARED",dict(attestation=a),"pending")
        db.flush();pid=p.id;db.commit();return "PENDING",pid,witness,expected
    except Exception: db.rollback();raise


def validate_response(body,expected,circuit,network,*,verified=False,proof_ref=None):
    date_key="verified_at" if verified else "generated_at"
    fields={"schema_version","status","proof_ref","circuit_version","public_inputs",date_key,"network","midnight_tx_id"}
    try:
        require(type(body) is dict and set(body)==fields and body["schema_version"]=="FairTender/proof/v1"
            and body["status"]==("VERIFIED" if verified else "GENERATED") and body["circuit_version"]==circuit
            and body["network"]==network and isinstance(body["proof_ref"],str) and 0<len(body["proof_ref"])<=2048
            and (proof_ref is None or body["proof_ref"]==proof_ref) and canonical(body["public_inputs"])==canonical(expected)
            and (body["midnight_tx_id"] is None or isinstance(body["midnight_tx_id"],str)),"Midnight response does not match expected public inputs.")
        stamp=datetime.fromisoformat(body[date_key].replace("Z","+00:00"));require(stamp.utcoffset() is not None)
        return stamp
    except (ValueError,TypeError,KeyError,AttributeError): raise HTTPException(409,"Invalid Midnight response.") from None


def persist_response(db,context,tender_id,proof_id,body,*,verified=False):
    try:
        _,_,circuit,network=proof_config();ev=read_evaluation(db,context,tender_id);rows=proof_rows(db,ev)
        require(len(rows)==1 and rows[0].id==proof_id);p=rows[0];a=attestation_record(db,p,ev);expected=expected_inputs(ev,a)
        require(p.status==("generated" if verified else "pending"))
        stamp=validate_response(body,expected,circuit,network,verified=verified,proof_ref=p.proof_ref if verified else None)
        if verified: require(p.circuit_version==circuit and p.network==network and p.generated_at is not None and stamp>=p.generated_at)
        p.proof_ref=body["proof_ref"];p.circuit_version=circuit;p.network=network;p.midnight_tx_id=body["midnight_tx_id"];p.public_inputs=expected
        if verified:
            p.status="verified";p.verified_at=stamp
            proof_audit(db,context,ev,p,"MIDNIGHT_PROOF_VERIFIED",dict(proof_ref=p.proof_ref,circuit_version=circuit,attestation_digest=a["digest"]),"success")
        else: p.status="generated";p.generated_at=stamp
        db.flush();db.commit()
    except Exception: db.rollback();raise


async def execute_verification(context,tender_id,evaluation_id,frozen_digest):
    async def phase(fn,*args,**kwargs): return await asyncio.to_thread(run_database_phase,fn,*args,**kwargs)
    url,token,circuit,network=proof_config();state,pid,data,expected=await phase(prepare_verification,context,tender_id,evaluation_id,frozen_digest)
    if state=="VERIFIED": return await phase(read_verification,context,tender_id)
    async with httpx.AsyncClient(base_url=url,headers={"Authorization":"Bearer "+token},timeout=httpx.Timeout(600,connect=10),trust_env=False,follow_redirects=False) as client:
        async def post(path,payload):
            try:
                r=await client.post(path,json=payload)
                if r.status_code!=200: raise HTTPException(503,"Midnight request unavailable; refresh verification status.")
                if len(r.content)>1048576: raise ValueError
                return r.json()
            except (httpx.HTTPError,ValueError): raise HTTPException(503,"Midnight response unavailable; refresh verification status.") from None
        if state=="PENDING":
            generated=await post("/v1/proofs/generate",data);validate_response(generated,expected,circuit,network)
            await phase(persist_response,context,tender_id,pid,generated);ref=generated["proof_ref"]
        else: ref=data
        verified=await post("/v1/proofs/verify",dict(schema_version="FairTender/proof/v1",proof_ref=ref,expected_public_inputs=expected))
        validate_response(verified,expected,circuit,network,verified=True,proof_ref=ref)
        await phase(persist_response,context,tender_id,pid,verified,verified=True)
    return await phase(read_verification,context,tender_id)
