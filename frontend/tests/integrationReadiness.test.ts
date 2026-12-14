import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { INITIAL_MOCK_ANALYSIS_RESULTS } from '../src/data/mockAnalysisResults'
import {
  DEFAULT_DEMO_SETTLEMENT_TADA,
  INITIAL_MOCK_ESCROWS,
  getConfiguredSettlementTadaForTender,
} from '../src/data/mockEscrows'
import { INITIAL_MOCK_QUOTATIONS } from '../src/data/mockQuotations'
import { INITIAL_MOCK_TENDERS } from '../src/data/mockTenders'
import {
  INITIAL_INTEGRITY_RECORDS,
  INITIAL_VERIFICATION_REQUIREMENTS,
} from '../src/data/mockVerifications'
import { assertAuditorAccess } from '../src/services/api/auditorApiCore'
import { assertBuyerAwardAccess } from '../src/services/api/contractApiCore'
import {
  assertBuyerInspectionAccess,
  assertSupplierDeliveryAccess,
} from '../src/services/api/deliveryApiCore'
import { assertBuyerEscrowActionAccess } from '../src/services/api/escrowApiCore'
import { assertBuyerEvaluationAccess } from '../src/services/api/evaluationApiCore'
import { assertBuyerVerificationAccess } from '../src/services/api/verificationApiCore'
import { evaluateContractAwardReadiness } from '../src/utils/contractAward'
import {
  DEMO_ESCROW_LOVELACE,
  formatLovelaceAsTestAda,
  mapEscrowDtoToSummary,
} from '../src/utils/contractEscrow'
import { mapEvaluationDtoToSummary } from '../src/utils/backendEvaluation'
import { mapInspectionDtoToSummary } from '../src/utils/deliveryIntegration'
import { canReleaseEscrow, canRequestRefund } from '../src/utils/escrowStateMachine'
import { evaluateTenderSubmissions } from '../src/utils/evaluationEngine'
import {
  evaluateTenderClosureSummary,
  mapClosureStatusDtoToDomain,
} from '../src/utils/tenderClosure'
import {
  isDemoVerificationSource,
  mapTenderVerificationDtoToSummary,
} from '../src/utils/tenderVerification'
import {
  formatTada,
  getExplorerTransactionUrl,
} from '../src/utils/transactionFormatters'

const FRONTEND_ROOT = path.resolve(process.cwd())

function readFrontendFile(relativePath: string): string {
  return fs.readFileSync(path.join(FRONTEND_ROOT, relativePath), 'utf8')
}

describe('FairTender Integration Readiness & End-to-End Verification', () => {
  it('completes end-to-end procurement gating invariants from closure to LKR/5 ADA separated settlement', () => {
    const baseTender = INITIAL_MOCK_TENDERS.find(
      (t) => t.reference === 'FT-2026-001',
    )!
    assert.ok(baseTender)

    const closedTender = {
      ...baseTender,
      status: 'Closed' as const,
      closureState: 'CLOSED' as const,
      acceptedBidCount: 4,
      frozenBidSet: 'frozen-ft-2026-001',
      progress: { ...baseTender.progress, submissionClosed: true },
    }

    const closureSummary = evaluateTenderClosureSummary({
      tender: closedTender,
      quotations: INITIAL_MOCK_QUOTATIONS,
      isIntegrationMode: false,
      activeRole: 'buyer',
    })
    assert.ok(closureSummary)
    assert.equal(closureSummary.state, 'CLOSED')
    assert.equal(closureSummary.isEmptyTender, false)
    assert.equal(closureSummary.canEvaluate, true)

    const quotations = INITIAL_MOCK_QUOTATIONS.filter(
      (q) => q.tenderId === closedTender.id,
    ).map((q) => ({
      ...q,
      isSealedPreDeadline: false,
      status: 'Under Review' as const,
    }))
    const analysisRecords = INITIAL_MOCK_ANALYSIS_RESULTS.filter(
      (a) => a.tenderId === closedTender.id,
    ).map((a) => ({ ...a, status: 'Review Completed' as const }))
    const verifications = INITIAL_VERIFICATION_REQUIREMENTS.filter(
      (v) => v.tenderId === closedTender.id,
    ).map((v) => ({ ...v, status: 'Verified' as const }))
    const integrity = INITIAL_INTEGRITY_RECORDS.filter(
      (i) => i.tenderId === closedTender.id,
    ).map((i) => ({
      ...i,
      integrityStatus: 'Intact (Local Hash Match)' as const,
    }))

    const evaluation = evaluateTenderSubmissions({
      tender: closedTender,
      quotations,
      analysisRecords,
      verificationRequirements: verifications,
      integrityRecords: integrity,
      auditTrail: [],
      reviewerIdentity: 'Buyer Readiness Evaluator',
    })
    assert.equal(evaluation.isReadyToAward, true)
    assert.equal(evaluation.recommendedQuotationId, 'quot-001-2')
    assert.equal(evaluation.recommendedAmountLkr, 2100000)

    const verificationSummary = mapTenderVerificationDtoToSummary(
      {
        verification_id: 'ver-1',
        evaluation_id: 'eval-1',
        tender_id: closedTender.id,
        status: 'VERIFIED',
        verification_source: 'DEMO',
        proof_ref: null,
        rule_commitment: 'rc-1',
        frozen_bid_set: 'frozen-ft-2026-001',
        eligibility_attestation_digest: null,
        winner_quotation_id: 'quot-001-2',
        selection_status: 'WINNER_SELECTED',
        bid_count: 4,
        circuit_version: null,
        network: 'demo',
        midnight_tx_id: null,
        generated_at: '2026-12-06T00:00:00Z',
        verified_at: '2026-12-06T00:01:00Z',
        error_code: null,
      },
      {
        isEndpointEnabled: true,
        isSimulated: true,
        activeRole: 'buyer',
        expectedEvaluationId: 'eval-1',
        expectedFrozenBidSet: 'frozen-ft-2026-001',
      },
    )
    assert.equal(verificationSummary.isDemoAuthorized, true)
    assert.equal(verificationSummary.isGenuineMidnightVerified, false)

    const evalSummary = mapEvaluationDtoToSummary({
      evaluation_id: 'eval-1',
      tender_id: closedTender.id,
      status: 'COMPLETED',
      rule_commitment: 'rc-1',
      frozen_bid_set: 'frozen-ft-2026-001',
      evaluation_method: 'lowest_price_eligible',
      algorithm_version: 'v1',
      winner_quotation_id: 'quot-001-2',
      winner_supplier_organization_id: 'org-supp-b',
      evaluated_at: '2026-12-06T00:00:00Z',
      results: [
        {
          quotation_id: 'quot-001-2',
          supplier_organization_id: 'org-supp-b',
          total_price_minor: 210_000_000,
          submission_sequence: 1,
          is_eligible: true,
          rank: 1,
          disqualification_reasons: [],
        },
      ],
    })

    const awardReadiness = evaluateContractAwardReadiness({
      isEndpointEnabled: true,
      activeRole: 'buyer',
      evaluation: evalSummary,
      verification: verificationSummary,
      existingContract: null,
    })
    assert.equal(awardReadiness.canAward, true)
    assert.equal(awardReadiness.isDemoAuthorizationOnly, true)

    assert.equal(DEFAULT_DEMO_SETTLEMENT_TADA, 5)
    assert.equal(getConfiguredSettlementTadaForTender('FT-2026-001'), 5)
    assert.equal(DEMO_ESCROW_LOVELACE, 5_000_000)
    assert.equal(formatTada(5), '5 ADA')
    assert.equal(
      formatLovelaceAsTestAda(DEMO_ESCROW_LOVELACE),
      '5 test ADA (5,000,000 lovelace)',
    )

    const inspectionSummary = mapInspectionDtoToSummary({
      inspection_id: 'insp-1',
      delivery_id: 'del-1',
      contract_id: 'ctr-1',
      decision: 'accepted',
      status: 'accepted',
      inspection_results: [
        { tender_item_id: 'item-1', quantity_accepted: 10, passed: true },
      ],
      notes: 'All units passed inspection.',
      contract_status: 'delivery_accepted',
      escrow_release_eligible: true,
      inspected_at: '2026-12-06T01:00:00Z',
      inspected_by: 'buyer-1',
    })
    assert.equal(inspectionSummary.escrowReleaseEligible, true)
    assert.equal(inspectionSummary.autoReleasesEscrow, false)

    const releasedDemoEscrow = INITIAL_MOCK_ESCROWS.find(
      (e) => e.tenderReference === 'FT-2026-004',
    )!
    assert.equal(releasedDemoEscrow.status, 'Released')
    assert.equal(releasedDemoEscrow.contractAmountLkr, 910000)
    assert.equal(releasedDemoEscrow.settlementAmountTada, 5)
    assert.equal(canReleaseEscrow(releasedDemoEscrow).allowed, false)
    assert.equal(canRequestRefund(releasedDemoEscrow).allowed, false)
  })

  it('handles no-bids, no-eligible-winner, verification failure, GENERATED vs VERIFIED, and reconciliation states safely', () => {
    const noBidsClosure = mapClosureStatusDtoToDomain({
      tender_id: 't-empty',
      tender_status: 'Closed',
      rule_version: 2,
      closure_state: 'NO_BIDS',
      rule_commitment: 'rc-empty',
      frozen_bid_set: null,
      accepted_bid_count: 0,
      cardano_tx_id: null,
      confirmations: null,
      network: 'preprod',
      explorer_url: null,
      submission_deadline: '2026-12-01T00:00:00Z',
      closed_at: '2026-12-01T01:00:00Z',
      deadline_passed: true,
    })
    assert.equal(noBidsClosure.closureState, 'NO_BIDS')

    const noEligibleEval = mapEvaluationDtoToSummary({
      evaluation_id: 'eval-none',
      tender_id: 't-none',
      status: 'NO_ELIGIBLE_BID',
      rule_commitment: 'rc-1',
      frozen_bid_set: 'fb-1',
      evaluation_method: 'lowest_price_eligible',
      algorithm_version: 'v1',
      winner_quotation_id: null,
      winner_supplier_organization_id: null,
      evaluated_at: '2026-12-06T00:00:00Z',
      results: [],
    })
    assert.equal(noEligibleEval.hasEligibleWinner, false)

    const generatedVerification = mapTenderVerificationDtoToSummary(
      {
        verification_id: 'ver-gen',
        evaluation_id: 'eval-1',
        tender_id: 't-1',
        status: 'GENERATED',
        verification_source: 'MIDNIGHT_PREPROD',
        proof_ref: 'proof-pending',
        rule_commitment: 'rc-1',
        frozen_bid_set: 'fb-1',
        eligibility_attestation_digest: null,
        winner_quotation_id: 'q-1',
        selection_status: 'WINNER_SELECTED',
        bid_count: 2,
        circuit_version: '1.0',
        network: 'midnight-testnet',
        midnight_tx_id: null,
        generated_at: '2026-12-06T00:00:00Z',
        verified_at: null,
        error_code: null,
      },
      {
        isEndpointEnabled: true,
        activeRole: 'buyer',
        expectedEvaluationId: 'eval-1',
        expectedFrozenBidSet: 'fb-1',
      },
    )
    assert.equal(generatedVerification.isGeneratedOnly, true)
    assert.equal(generatedVerification.isVerified, false)
    assert.equal(generatedVerification.isGenuineMidnightVerified, false)
    assert.equal(isDemoVerificationSource('DEMO'), true)

    const failedVerification = mapTenderVerificationDtoToSummary(
      {
        verification_id: 'ver-fail',
        evaluation_id: 'eval-1',
        tender_id: 't-1',
        status: 'FAILED',
        verification_source: null,
        proof_ref: null,
        rule_commitment: 'rc-1',
        frozen_bid_set: 'fb-1',
        eligibility_attestation_digest: null,
        winner_quotation_id: null,
        selection_status: 'NO_ELIGIBLE_BID',
        bid_count: 2,
        circuit_version: null,
        network: null,
        midnight_tx_id: null,
        generated_at: null,
        verified_at: null,
        error_code: 'CIRCUIT_CONSTRAINT_FAILED',
      },
      { isEndpointEnabled: true, activeRole: 'buyer' },
    )
    assert.equal(failedVerification.status, 'FAILED')
    assert.equal(failedVerification.winnerQuotationId, null)

    const reconciliationEscrow = mapEscrowDtoToSummary({
      escrow_id: 'esc-rec',
      contract_id: 'ctr-rec',
      tender_id: 't-rec',
      status: 'SPENT_UNVERIFIED',
      operation_state: 'RECONCILIATION_REQUIRED',
      amount_lovelace: DEMO_ESCROW_LOVELACE,
      contract_value_minor: 210_000_000,
      currency: 'LKR',
      network: 'preprod',
      script_address: null,
      escrow_commitment: null,
      rule_commitment: null,
      datum_hash: null,
      authorization_mode: 'DEMO',
      deadline_at: null,
      lock_tx_id: null,
      release_tx_id: null,
      refund_tx_id: null,
      explorer_url: null,
      confirmations: null,
      can_lock: false,
      can_release: false,
      can_refund: false,
      locked_at: null,
      released_at: null,
      refunded_at: null,
      updated_at: null,
      error_code: 'TX_UNCONFIRMED',
    })
    assert.equal(reconciliationEscrow.isReconciliationRequired, true)
    assert.equal(reconciliationEscrow.isSpentUnverified, true)
    assert.equal(reconciliationEscrow.isSettlementSuccess, false)
    assert.equal(reconciliationEscrow.contractValueLkr, 2100000)
  })

  it('keeps all unconfirmed integration flags disabled by default and enforces preprod testnet', () => {
    const envExample = readFrontendFile('.env.example')
    const envConfigSource = readFrontendFile('src/config/env.ts')

    const disabledFlags = [
      'VITE_ENABLE_AI',
      'VITE_ENABLE_MIDNIGHT',
      'VITE_ENABLE_CARDANO',
      'VITE_ENABLE_BID_SUBMISSION',
      'VITE_ENABLE_TENDER_CLOSURE',
      'VITE_ENABLE_TENDER_EVALUATION',
      'VITE_ENABLE_MIDNIGHT_VERIFICATION',
      'VITE_ENABLE_CONTRACT_AWARD',
      'VITE_ENABLE_ESCROW_INTEGRATION',
      'VITE_ENABLE_DELIVERY_INTEGRATION',
      'VITE_ENABLE_AUDITOR_INTEGRATION',
    ]

    for (const flag of disabledFlags) {
      assert.ok(
        envExample.includes(`${flag}=false`),
        `${flag}=false missing from .env.example`,
      )
      assert.ok(
        envConfigSource.includes(flag),
        `${flag} missing from src/config/env.ts`,
      )
    }

    assert.ok(envExample.includes('VITE_APP_MODE=demo'))
    assert.ok(envExample.includes('VITE_CARDANO_NETWORK=preprod'))
    assert.ok(envConfigSource.includes("return 'preprod'"))
  })

  it('enforces API role isolation and route protection across Buyer, Supplier, and Auditor portals', () => {
    assert.throws(() => assertBuyerEvaluationAccess('supplier'))
    assert.throws(() => assertBuyerEvaluationAccess('auditor'))
    assert.throws(() => assertBuyerVerificationAccess('supplier'))
    assert.throws(() => assertBuyerAwardAccess('auditor'))
    assert.throws(() => assertBuyerEscrowActionAccess('supplier'))
    assert.throws(() => assertSupplierDeliveryAccess('buyer'))
    assert.throws(() => assertBuyerInspectionAccess('supplier'))
    assert.throws(() => assertAuditorAccess('buyer'))
    assert.throws(() => assertAuditorAccess('supplier'))

    const routerSource = readFrontendFile('src/routes/AppRouter.tsx')
    const protectedSource = readFrontendFile('src/routes/ProtectedRoute.tsx')
    const roleProtectedSource = readFrontendFile(
      'src/routes/RoleProtectedRoute.tsx',
    )

    assert.ok(routerSource.includes('<ProtectedRoute allowOnboardingPending>'))
    assert.ok(routerSource.includes("<RoleProtectedRoute allowedRoles={['buyer']}>"))
    assert.ok(
      routerSource.includes("<RoleProtectedRoute allowedRoles={['supplier']}>"),
    )
    assert.ok(
      routerSource.includes("<RoleProtectedRoute allowedRoles={['auditor']}>"),
    )
    assert.ok(protectedSource.includes('ROUTES.ONBOARDING'))
    assert.ok(roleProtectedSource.includes('ROLE_HOME_ROUTES[user.role]'))
  })

  it('prevents silent mock fallback in Integration Mode and blocks fabricated explorer links for demo records', () => {
    const integrationGuardedFiles = [
      'src/hooks/useDocumentAnalysis.ts',
      'src/hooks/useAnalysisReview.ts',
      'src/hooks/useQuotationComparison.ts',
      'src/hooks/useAuditReport.ts',
      'src/hooks/useDeliveryForm.ts',
      'src/hooks/useEscrowFunding.ts',
      'src/hooks/usePaymentRelease.ts',
      'src/hooks/useTransactionStatus.ts',
      'src/hooks/useEscrows.ts',
      'src/hooks/useDeliveries.ts',
      'src/hooks/useDeliveryInspection.ts',
      'src/pages/buyer/VerificationDetailsPage.tsx',
      'src/pages/supplier/AwardedContractsPage.tsx',
      'src/pages/supplier/ContractDetailsPage.tsx',
    ]

    for (const filePath of integrationGuardedFiles) {
      const content = readFrontendFile(filePath)
      assert.ok(
        content.includes('isIntegrationMode'),
        `${filePath} must check isIntegrationMode before accessing demo store/adapters`,
      )
    }

    for (const escrow of INITIAL_MOCK_ESCROWS) {
      assert.equal(escrow.isDemoRecord, true)
      assert.equal(escrow.fundingTxHash, null)
      assert.equal(escrow.releaseTxHash, null)
      assert.equal(
        getExplorerTransactionUrl(
          escrow.fundingTxHash ?? 'a'.repeat(64),
          escrow.network,
          escrow.isDemoRecord,
        ),
        null,
      )
    }
  })
})
