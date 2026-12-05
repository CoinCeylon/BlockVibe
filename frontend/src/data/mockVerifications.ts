import { INITIAL_MOCK_QUOTATIONS } from './mockQuotations'
import { INITIAL_MOCK_TENDERS } from './mockTenders'
import type { EvaluationAuditEvent } from '../types/evaluation'
import type {
  QuotationIntegrityRecord,
  VerificationRequestHistoryItem,
  VerificationRequirementRecord,
} from '../types/verification'
import { buildVerificationRequirementsForQuotation } from '../utils/eligibilityMatcher'
import { createIntegrityRecordFromQuotation } from '../utils/quotationIntegrity'

function buildSeedVerificationRequirements(): VerificationRequirementRecord[] {
  const results: VerificationRequirementRecord[] = []

  for (const quotation of INITIAL_MOCK_QUOTATIONS) {
    if (quotation.status === 'Draft') continue
    const tender = INITIAL_MOCK_TENDERS.find((t) => t.id === quotation.tenderId)
    if (!tender) continue

    // FT-2026-001 scenarios (Suppliers A-E) & historical FT-2026-004 use explicitly
    // labelled synthetic demo verified presets so Phase 7 evaluation works out of the box.
    // FT-2026-002 (owned by demo-supplier-001) & FT-2026-003 start with pending/unrequested
    // credentials so supplier proof requests & pending evaluation states can be tested live.
    const useDemoVerifiedPreset =
      tender.id === 'tender-ft-2026-001' || tender.id === 'tender-ft-2026-004'

    results.push(
      ...buildVerificationRequirementsForQuotation(
        quotation,
        tender,
        useDemoVerifiedPreset ? 'Verified' : 'Not Requested',
        useDemoVerifiedPreset,
      ),
    )
  }

  return results
}

function buildSeedIntegrityRecords(): QuotationIntegrityRecord[] {
  return INITIAL_MOCK_QUOTATIONS.filter((q) => q.status !== 'Draft').map((q) =>
    createIntegrityRecordFromQuotation(q, true),
  )
}

export const INITIAL_VERIFICATION_REQUIREMENTS: VerificationRequirementRecord[] =
  buildSeedVerificationRequirements()

export const INITIAL_VERIFICATION_HISTORY: VerificationRequestHistoryItem[] = [
  {
    id: 'vhist-001',
    requestReference: 'VREQ-DEMO-001',
    requirementId: 'ver-quot-001-2-fin',
    quotationId: 'quot-001-2',
    tenderReference: 'FT-2026-001',
    supplierId: 'demo-supplier-002',
    requirementName: 'Financial Eligibility',
    outcomeStatus: 'Verified',
    requestedAt: '2026-11-24T14:45:00.000Z',
    note: 'Synthetic demonstration verification record (Not live Midnight proof).',
    isSimulatedDemo: true,
  },
]

export const INITIAL_INTEGRITY_RECORDS: QuotationIntegrityRecord[] =
  buildSeedIntegrityRecords()

export const INITIAL_EVALUATION_AUDIT_EVENTS: EvaluationAuditEvent[] = [
  {
    id: 'eaud-001',
    tenderId: 'tender-ft-2026-004',
    eventType: 'Evaluation Completed',
    reference: 'FT-2026-004',
    timestamp: '2026-10-01T10:00:00.000Z',
    actor: 'Nadia Perera (Demo Mode)',
    outcome: 'Qualified',
    description:
      'Application-level demo evaluation completed for Lecture Hall Ergonomic Seating & Desks.',
  },
  {
    id: 'eaud-002',
    tenderId: 'tender-ft-2026-004',
    eventType: 'Award Confirmed',
    reference: 'QT-2026-008',
    timestamp: '2026-10-02T11:30:00.000Z',
    actor: 'Nadia Perera (Demo Mode)',
    outcome: 'Awarded (LKR 910,000)',
    description:
      'Application-level demo contract award confirmed for Apex Scientific & Systems (Pvt) Ltd.',
  },
]
