"""Offline contract and recovery checks; all external operations are mocked."""
import base64
import unittest
from datetime import datetime,timezone
from unittest.mock import Mock, AsyncMock, patch
from uuid import uuid4
from fastapi import HTTPException
from pydantic import ValidationError
from app.integrations.cardano import EscrowLockRequest,EscrowLockReceipt
from app.services.runtime_signer import fingerprint,validate_signed_request
from app.services.midnight_service import attestation_preimage,validate_response
from app.services import escrow_service as escrow
from app.schemas.lifecycle import AcknowledgeRequest
from app.main import app


def synthetic_request():
    tender,winner,buyer,supplier,demo=map(str,(uuid4(),uuid4(),uuid4(),uuid4(),uuid4()))
    snapshot=dict(mode="DEMO",tender_id=tender,winner_id=winner,buyer_organization_id=buyer,supplier_organization_id=supplier,
        demo_verification_id=demo,rule_commitment="a"*64,frozen_bid_set="b"*64,deadline_ms=2000000,
        rule_anchor=dict(cardano_tx_id="c"*64),frozen_anchor=dict(cardano_tx_id="d"*64))
    mapping=dict(network="preprod",buyer_organization_id=buyer,supplier_organization_id=supplier,
        buyer_address="addr_test1"+"q"*56,supplier_address="addr_test1"+"p"*56,coordinator_address="addr_test1"+"r"*56)
    payload=dict(mode="DEMO",tender_id=tender,winner_id=winner,rule_commitment="a"*64,frozen_bid_set="b"*64,
        proof_ref="demo:"+demo,buyer_address=mapping["buyer_address"],supplier_address=mapping["supplier_address"],
        coordinator_address=mapping["coordinator_address"],amount_lovelace=5000000,deadline_ms=2000000,expires_ms=1300000)
    req=EscrowLockRequest.model_validate(dict(authorization=dict(payload=payload,signature=base64.b64encode(bytes(64)).decode()),rule_tx="c"*64,frozen_tx="d"*64))
    return snapshot,mapping,req


class LifecycleContractTests(unittest.TestCase):
    def test_signer_policy(self):
        s,m,r=synthetic_request(); self.assertEqual(validate_signed_request(r,s,m,start_ms=1000000,end_ms=1000000),r)
    def test_wrong_winner(self):
        s,m,r=synthetic_request(); s["winner_id"]=str(uuid4())
        with self.assertRaises(HTTPException): validate_signed_request(r,s,m)
    def test_wrong_amount(self):
        s,m,r=synthetic_request();p=r.authorization.payload.model_copy(update={"amount_lovelace":6000000})
        with self.assertRaises(HTTPException): validate_signed_request(r.model_copy(update={"authorization":r.authorization.model_copy(update={"payload":p})}),s,m)
    def test_fingerprint_includes_signature(self):
        _,_,r=synthetic_request(); changed=r.model_copy(update={"authorization":r.authorization.model_copy(update={"signature":base64.b64encode(bytes([1])*64).decode()})})
        self.assertNotEqual(fingerprint(r),fingerprint(changed))
    def test_fingerprint_includes_anchor_reference(self):
        _,_,r=synthetic_request();self.assertNotEqual(fingerprint(r),fingerprint(r.model_copy(update={"rule_tx":"e"*64})))
    def test_acknowledgement_strict(self):
        for value in (False,1,"true"):
            with self.assertRaises(ValidationError): AcknowledgeRequest(acknowledged=value)
    def test_attestation_domain(self):
        self.assertEqual(attestation_preimage({"z":True,"a":1}),b'["FairTender/eligibility/v1",{"a":1,"z":true}]')
    def test_midnight_exact_inputs(self):
        expected=dict(tender_id=str(uuid4()),winner_id=None,bid_count=1,selection_status="NO_ELIGIBLE_BID")
        body=dict(schema_version="FairTender/proof/v1",status="VERIFIED",proof_ref="artifact:1",circuit_version="v1",public_inputs=expected,
            verified_at="2026-12-13T00:00:00Z",network="test",midnight_tx_id=None)
        self.assertIsNotNone(validate_response(body,expected,"v1","test",verified=True,proof_ref="artifact:1"))
        for change in ({"proof_ref":"artifact:2"},{"circuit_version":"v2"},{"public_inputs":dict(expected,winner_id=str(uuid4()))}):
            with self.assertRaises(HTTPException): validate_response(dict(body,**change),expected,"v1","test",verified=True,proof_ref="artifact:1")
    def test_routes_registered(self):
        paths=app.openapi()["paths"]
        for path,method in [("/tenders/{tender_id}/evaluate","post"),("/tenders/{tender_id}/evaluation","get"),
            ("/tenders/{tender_id}/verification","post"),("/tenders/{tender_id}/verification","get"),
            ("/tenders/{tender_id}/award","post"),("/contracts/{contract_id}/escrow/lock","post"),
            ("/contracts/{contract_id}/escrow/release","post"),("/contracts/{contract_id}/escrow/refund","post"),
            ("/contracts/{contract_id}/escrow","get"),("/contracts/{contract_id}/deliveries","post"),
            ("/deliveries/{delivery_id}/inspect","post"),("/auditor/tenders/{tender_id}/records","get")]:
            self.assertIn(method,paths["/api/v1"+path])


class EscrowRecoveryTests(unittest.IsolatedAsyncioTestCase):
    async def test_uncertain_lock_never_resubmits(self):
        _,_,req=synthetic_request(); cardano=Mock();cardano.get_escrow_operation=AsyncMock(return_value=Mock(state="RECONCILIATION_REQUIRED"));cardano.lock_escrow=AsyncMock()
        manager=Mock();manager.__aenter__=AsyncMock(return_value=cardano);manager.__aexit__=AsyncMock(return_value=False)
        with patch.object(escrow,"escrow_gate"),patch.object(escrow,"phase",new=AsyncMock(return_value=(None,req,"RECONCILIATION_REQUIRED",None))),patch.object(escrow.CardanoConfig,"from_env"),patch.object(escrow,"CardanoClient",return_value=manager):
            with self.assertRaises(HTTPException):await escrow.execute_lock(Mock(),uuid4())
        cardano.lock_escrow.assert_not_awaited()
    async def test_uncertain_settlement_never_resubmits(self):
        _,_,req=synthetic_request();receipt=Mock();receipt.terms=req.authorization.payload
        cardano=Mock();cardano.get_escrow_status=AsyncMock(return_value=Mock(status="LOCKED"));cardano.release_escrow=AsyncMock();cardano.refund_escrow=AsyncMock()
        manager=Mock();manager.__aenter__=AsyncMock(return_value=cardano);manager.__aexit__=AsyncMock(return_value=False)
        with patch.object(escrow,"escrow_gate"),patch.object(escrow,"phase",new=AsyncMock(return_value=(receipt,"RECONCILIATION_REQUIRED",None))),patch.object(escrow.CardanoConfig,"from_env"),patch.object(escrow,"CardanoClient",return_value=manager):
            with self.assertRaises(HTTPException):await escrow.execute_settlement(Mock(),uuid4(),"release")
        cardano.release_escrow.assert_not_awaited();cardano.refund_escrow.assert_not_awaited()
