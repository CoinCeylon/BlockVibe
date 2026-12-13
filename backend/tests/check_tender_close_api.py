"""Mock HTTP tests; no database or external blockchain requests."""
import os
import unittest
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from unittest.mock import Mock, AsyncMock, patch
from uuid import uuid4
from fastapi import HTTPException
from fastapi.testclient import TestClient
from app.main import app
from app.api import tenders as api
from app.core.authorization import OrganizationContext, get_organization_context
from app.core.database import get_db
from app.schemas.closure import ClosureStatusResponse
from app.services.rule_payload import PAYLOAD_VERSION
from app.services.bid_prepare import BID_PAYLOAD_VERSION
from app.integrations.cardano import CardanoError


class ClosureAPITests(unittest.TestCase):
    def setUp(self):
        self.id = uuid4()
        self.context = OrganizationContext(uuid4(), uuid4(), "Buyer", "buyer", "buyer")
        self.db = Mock()
        self.url = f"/api/v1/tenders/{self.id}"
        now = datetime.now(timezone.utc)
        self.ready = ClosureStatusResponse(tender_id=self.id, tender_status="published",
            rule_version=1, closure_state="READY", rule_commitment="a"*64,
            accepted_bid_count=1, submission_deadline=now-timedelta(seconds=1), deadline_passed=True)
        self.closed = self.ready.model_copy(update={"closure_state":"CLOSED", "tender_status":"closed",
            "frozen_bid_set":"b"*64, "cardano_tx_id":"c"*64, "confirmations":2,
            "network":"preprod", "closed_at":now,
            "explorer_url":"https://preprod.cardanoscan.io/transaction/"+"c"*64})
        old = app.dependency_overrides.copy()
        self.addCleanup(lambda: (app.dependency_overrides.clear(), app.dependency_overrides.update(old)))
        app.dependency_overrides[get_organization_context] = lambda: self.context
        def db_override():
            yield self.db
        app.dependency_overrides[get_db] = db_override
        env = patch.dict(os.environ, {"FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION":"", "FAIRTENDER_APPROVED_BID_PAYLOAD_VERSION":""})
        env.start(); self.addCleanup(env.stop)
        p = patch.object(api, "get_closure_status", return_value=self.ready)
        self.status = p.start(); self.addCleanup(p.stop)
        p = patch.object(api, "dispatch_closure", new_callable=AsyncMock, return_value=self.closed)
        self.dispatch = p.start(); self.addCleanup(p.stop)
        self.client = TestClient(app); self.addCleanup(self.client.close)

    def enable(self):
        os.environ["FAIRTENDER_APPROVED_RULE_PAYLOAD_VERSION"] = PAYLOAD_VERSION
        os.environ["FAIRTENDER_APPROVED_BID_PAYLOAD_VERSION"] = BID_PAYLOAD_VERSION

    def post(self, body=None):
        return self.client.post(self.url+"/close", json={"expected_rule_version":1} if body is None else body)

    def blocked(self, response, code):
        self.assertEqual(response.status_code, code, response.text)
        self.dispatch.assert_not_awaited()

    def test_read_status(self):
        r = self.client.get(self.url+"/closure")
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["closure_state"], "READY")
        self.assertEqual(r.headers["Cache-Control"], "no-store")
        self.dispatch.assert_not_awaited()

    def test_disabled(self):
        self.blocked(self.post(), 503)

    def test_foreign(self):
        self.status.side_effect = HTTPException(404,"Tender not found.")
        self.blocked(self.post(),404)

    def test_supplier(self):
        self.context = replace(self.context, role="supplier", organization_type="supplier")
        self.blocked(self.post(),403)
        self.status.assert_not_called()

    def test_revision(self):
        self.blocked(self.post({"expected_rule_version":2}),409)

    def test_invalid(self):
        for body in ({}, {"expected_rule_version":True}, {"expected_rule_version":"1"}, {"expected_rule_version":0}, {"expected_rule_version":1,"extra":1}):
            self.blocked(self.post(body),422)
        self.status.assert_not_called()

    def test_early(self):
        self.status.return_value = self.ready.model_copy(update={"closure_state":"NOT_READY","deadline_passed":False})
        self.blocked(self.post(),409)

    def test_uncertain_bid(self):
        self.enable()
        self.status.return_value = self.ready.model_copy(update={"closure_state":"RECONCILIATION_REQUIRED"})
        self.blocked(self.post(),409)

    def test_closed_idempotent(self):
        self.status.return_value = self.closed
        self.blocked(self.post(),200)

    def test_no_bids_idempotent(self):
        self.status.return_value = self.ready.model_copy(update={"closure_state":"NO_BIDS","tender_status":"closed","accepted_bid_count":0})
        r = self.post(); self.blocked(r,200)
        self.assertIsNone(r.json()["frozen_bid_set"])

    def test_dispatch(self):
        self.enable()
        async def run(*args):
            self.db.close.assert_called_once()
            return self.closed
        self.dispatch.side_effect = run
        r = self.post()
        self.assertEqual(r.status_code,200,r.text)
        self.assertEqual(r.json()["closure_state"],"CLOSED")
        self.dispatch.assert_awaited_once_with(self.context,self.id,1)

    def test_uncertain_cardano(self):
        self.enable()
        self.dispatch.side_effect = CardanoError("synthetic", code="TEST_UNCERTAIN", outcome="UNCERTAIN", operation="create_anchor")
        r = self.post(); self.assertEqual(r.status_code,409,r.text)
        self.assertIn("reconciliation",r.json()["detail"])

    def test_read_failure(self):
        self.enable()
        self.dispatch.side_effect = CardanoError("synthetic",code="TEST_READ_FAILURE",outcome="READ_FAILED",operation="verify_anchor")
        r = self.post(); self.assertEqual(r.status_code,503,r.text)
        self.assertNotIn("synthetic",r.text)


class FrozenRecoveryTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        from app.services import frozen_execution as svc
        from app.services.frozen_prepare import PreparedFrozenSet
        from app.integrations.cardano.schemas import AnchorReceipt
        self.svc = svc
        self.context = OrganizationContext(uuid4(), uuid4(), "Buyer", "buyer", "buyer")
        self.prepared = PreparedFrozenSet(uuid4(), 1, "a"*64, 1, "b"*64, uuid4(), uuid4(), "RECONCILIATION_REQUIRED")
        self.tx = "c"*64
        self.receipt = AnchorReceipt(status="CONFIRMED",network="preprod",cardano_tx_id=self.tx,
            kind="frozen",commitment=self.prepared.commitment,confirmations=2,block_height=101,
            explorer="https://preprod.cardanoscan.io/transaction/"+self.tx)
        self.cardano = Mock()
        self.cardano.create_anchor = AsyncMock()
        self.cardano.health = AsyncMock()
        self.cardano.verify_anchor = AsyncMock(return_value=self.receipt)
        self.cardano.get_anchor_operation = AsyncMock()
        self.reported = self.tx
        self.recorded = []
        def phase(function, *args, **kwargs):
            if function is svc.read_frozen_execution:
                return self.prepared, self.reported
            if function is svc.record_frozen_transaction:
                self.recorded.append(args[-1]); return None
            if function is svc.finalize_frozen:
                return {"closure_state":"CLOSED"}
            raise AssertionError("Unexpected write phase")
        p=patch.object(svc,"run_database_phase",side_effect=phase); p.start(); self.addCleanup(p.stop)
        p=patch.object(svc,"ensure_submission_enabled"); p.start(); self.addCleanup(p.stop)

    async def run_recovery(self):
        return await self.svc.execute_frozen(self.context,self.prepared.tender_id,1,cardano=self.cardano)

    async def test_known_frozen_recovery(self):
        result=await self.run_recovery()
        self.assertEqual(result["closure_state"],"CLOSED")
        self.assertEqual(self.recorded,[self.tx])
        self.cardano.create_anchor.assert_not_awaited()
        self.cardano.get_anchor_operation.assert_not_awaited()
        self.cardano.verify_anchor.assert_awaited_once_with(tx_hash=self.tx,kind="frozen",digest=self.prepared.commitment)

    async def test_unknown_frozen_recovery(self):
        from app.integrations.cardano.schemas import AnchorOperationEvidence
        self.reported=None
        self.cardano.get_anchor_operation.return_value=AnchorOperationEvidence(network="preprod",kind="frozen",
            commitment=self.prepared.commitment,state="COMPLETED",cardano_tx_id=self.tx,reported_tx_id=self.tx,
            error_code=None,updated_at="2026-12-12T00:00:00.000Z",in_progress=False)
        result=await self.run_recovery()
        self.assertEqual(result["closure_state"],"CLOSED")
        self.cardano.create_anchor.assert_not_awaited()
        self.cardano.get_anchor_operation.assert_awaited_once_with(kind="frozen",digest=self.prepared.commitment)
        self.assertEqual(self.recorded,[self.tx])

    async def test_wrong_verification_receipt(self):
        self.cardano.verify_anchor.return_value=self.receipt.model_copy(update={"commitment":"d"*64})
        with self.assertRaises(HTTPException) as ctx:
            await self.run_recovery()
        self.assertEqual(ctx.exception.status_code,409)
        self.assertEqual(self.recorded,[])
        self.cardano.create_anchor.assert_not_awaited()
