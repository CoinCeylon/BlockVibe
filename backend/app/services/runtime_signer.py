"""Trusted runtime signer bridge; never accepts raw frontend input."""
import json
import os
import subprocess
import time
from pathlib import Path
from fastapi import HTTPException
from app.core.commitments import canonical, is_hash, sha256
from app.integrations.cardano import EscrowLockRequest


def fingerprint(request):
    return sha256(canonical(request.model_dump(mode="json")).encode("utf-8"))


def trusted_config():
    try:
        if os.environ.get("FAIRTENDER_RUNTIME_SIGNING_ENABLED") != "1":
            raise ValueError
        node=Path(os.environ["FAIRTENDER_NODE_EXECUTABLE"])
        script=Path(os.environ["FAIRTENDER_RUNTIME_SIGNER_PATH"])
        directory=Path(os.environ["FAIRTENDER_RUNTIME_SIGNER_CONFIG_DIR"])
        pin=os.environ["FAIRTENDER_COORDINATOR_PUBLIC_KEY_SHA256"]
        if not (node.is_absolute() and node.is_file() and script.is_absolute() and script.is_file()
                and script.name=="runtimeEscrowSignerCli.mjs" and directory.is_absolute() and directory.is_dir() and is_hash(pin)):
            raise ValueError
        config_path=directory/"config.json"
        if not 0<config_path.stat().st_size<=65536: raise ValueError
        config=json.loads(config_path.read_text(encoding="utf-8"))
        if set(config)!={"purpose","wallet_mapping"} or config["purpose"]!="FAIRTENDER_DEMO_RUNTIME_V1": raise ValueError
        mapping=config["wallet_mapping"]
        if set(mapping)!={"network","buyer_organization_id","supplier_organization_id","buyer_address","supplier_address","coordinator_address"} or mapping["network"]!="preprod": raise ValueError
        child={k:os.environ[k] for k in ("SystemRoot","SYSTEMROOT","WINDIR","TEMP","TMP") if k in os.environ}
        child.update(FAIRTENDER_RUNTIME_SIGNING_ENABLED="1",FAIRTENDER_RUNTIME_SIGNER_CONFIG_DIR=str(directory),
                     FAIRTENDER_COORDINATOR_PUBLIC_KEY_SHA256=pin)
        return node.resolve(),script.resolve(),child,mapping
    except (OSError,KeyError,ValueError,TypeError):
        raise HTTPException(503,"Trusted runtime signer is not provisioned.") from None


def validate_signed_request(request,snapshot,mapping,*,start_ms=None,end_ms=None):
    p=request.authorization.payload
    expected=dict(mode="DEMO",tender_id=snapshot["tender_id"],winner_id=snapshot["winner_id"],
        rule_commitment=snapshot["rule_commitment"],frozen_bid_set=snapshot["frozen_bid_set"],
        proof_ref="demo:"+snapshot["demo_verification_id"],amount_lovelace=5000000,deadline_ms=snapshot["deadline_ms"],
        buyer_address=mapping["buyer_address"],supplier_address=mapping["supplier_address"],coordinator_address=mapping["coordinator_address"])
    actual=p.model_dump(mode="json")
    expiry=actual.pop("expires_ms")
    valid=(actual==expected and snapshot["mode"]=="DEMO" and mapping["network"]=="preprod"
        and mapping["buyer_organization_id"]==snapshot["buyer_organization_id"]
        and mapping["supplier_organization_id"]==snapshot["supplier_organization_id"]
        and request.rule_tx==snapshot["rule_anchor"]["cardano_tx_id"]
        and request.frozen_tx==snapshot["frozen_anchor"]["cardano_tx_id"]
        and request.rule_tx!=request.frozen_tx and expiry<=p.deadline_ms)
    if start_ms is not None or end_ms is not None:
        valid=valid and start_ms is not None and end_ms is not None and end_ms<expiry<=min(end_ms+300000,p.deadline_ms) and expiry>=min(start_ms+300000,p.deadline_ms)
    if not valid: raise HTTPException(409,"Signed authorization does not match the trusted procurement snapshot.")
    return request


def invoke_runtime_signer(snapshot):
    node,script,env,mapping=trusted_config()
    if mapping["buyer_organization_id"]!=snapshot["buyer_organization_id"] or mapping["supplier_organization_id"]!=snapshot["supplier_organization_id"]:
        raise HTTPException(409,"Approved wallet mapping does not match the evaluated winner.")
    try:
        raw=json.dumps(snapshot,ensure_ascii=False,allow_nan=False,separators=(",",":")).encode("utf-8")
        if len(raw)>65536: raise ValueError
        start=int(time.time()*1000)
        completed=subprocess.run([str(node),str(script)],cwd=str(script.parent.parent),env=env,input=raw,
                                 capture_output=True,timeout=15,shell=False,check=False)
        end=int(time.time()*1000)
        if completed.returncode!=0 or completed.stderr or not 0<len(completed.stdout)<=65536: raise ValueError
        request=EscrowLockRequest.model_validate_json(completed.stdout)
    except (OSError,ValueError,TypeError,subprocess.SubprocessError):
        raise HTTPException(503,"Coordinator signing failed.") from None
    # The trusted Node signer checks its Ed25519 signature and public key pin.
    # The Cardano service independently verifies it before execution.
    return validate_signed_request(request,snapshot,mapping,start_ms=start,end_ms=end)
