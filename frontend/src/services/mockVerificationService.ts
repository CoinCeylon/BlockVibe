import type {
  QuotationIntegrityRecord,
  QuotationSnapshotValues,
  VerificationRequestHistoryItem,
  VerificationRequirementRecord,
  VerificationStatus,
} from '../types/verification'
import { buildVerificationRequirementsForQuotation } from '../utils/eligibilityMatcher'
import {
  computeLocalQuotationHash,
  createIntegrityRecordFromQuotation,
} from '../utils/quotationIntegrity'
import {
  getProcurementStoreState,
  updateProcurementStoreState,
} from './mockProcurementStore'
import type {
  MidnightVerificationAdapter,
  RequestVerificationInput,
  VerificationRequirementsFilter,
  VerificationServiceResponse,
} from './verificationService'

function simulateDelay(ms = 220): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function wrapDemo<T>(
  data: T,
  message?: string,
): VerificationServiceResponse<T> {
  return {
    data,
    isSimulatedDemo: true,
    message,
  }
}

function ensureVerificationStoreSynced(): void {
  const state = getProcurementStoreState()
  const reqQuotationIds = new Set(
    state.verificationRequirements.map((r) => r.quotationId),
  )
  const integrityQuotationIds = new Set(
    state.integrityRecords.map((i) => i.quotationId),
  )

  const newReqs: VerificationRequirementRecord[] = []
  const newIntegrity: QuotationIntegrityRecord[] = []

  for (const quotation of state.quotations) {
    if (quotation.status === 'Draft') continue
    const tender = state.tenders.find((t) => t.id === quotation.tenderId)
    if (!tender) continue

    if (!reqQuotationIds.has(quotation.id)) {
      newReqs.push(
        ...buildVerificationRequirementsForQuotation(
          quotation,
          tender,
          'Not Requested',
          false,
        ),
      )
    }

    if (!integrityQuotationIds.has(quotation.id)) {
      newIntegrity.push(createIntegrityRecordFromQuotation(quotation, true))
    }
  }

  if (newReqs.length > 0 || newIntegrity.length > 0) {
    updateProcurementStoreState((prev) => ({
      ...prev,
      verificationRequirements: [...newReqs, ...prev.verificationRequirements],
      integrityRecords: [...newIntegrity, ...prev.integrityRecords],
    }))
  }
}

export const mockVerificationService: MidnightVerificationAdapter = {
  async getVerificationRequirements(filter?: VerificationRequirementsFilter) {
    await simulateDelay(160)
    ensureVerificationStoreSynced()
    const { verificationRequirements } = getProcurementStoreState()

    const filtered = verificationRequirements.filter((item) => {
      if (filter?.tenderId && item.tenderId !== filter.tenderId) return false
      if (filter?.supplierId && item.supplierId !== filter.supplierId)
        return false
      if (filter?.quotationId && item.quotationId !== filter.quotationId)
        return false
      return true
    })

    return wrapDemo(filtered)
  },

  async requestVerification({
    requirementId,
    simulatedOutcome = 'Verified',
    note,
  }: RequestVerificationInput) {
    await simulateDelay(320)
    ensureVerificationStoreSynced()

    if (simulatedOutcome === 'Service Unavailable') {
      updateProcurementStoreState((prev) => ({
        ...prev,
        verificationRequirements: prev.verificationRequirements.map((req) =>
          req.id === requirementId
            ? {
                ...req,
                status: 'Service Unavailable',
                failureOrReviewReason:
                  'Simulated Midnight verification service unavailable. Retry when service responds.',
                updatedAt: new Date().toISOString(),
              }
            : req,
        ),
      }))
      throw new Error(
        'Midnight verification service unavailable (simulated error state). Failed verification cannot be treated as successful.',
      )
    }

    let updated: VerificationRequirementRecord | null = null
    const now = new Date().toISOString()

    updateProcurementStoreState((prev) => {
      const target = prev.verificationRequirements.find(
        (r) => r.id === requirementId,
      )
      if (!target) {
        throw new Error('Verification requirement record not found.')
      }

      const nextStatus: VerificationStatus = simulatedOutcome
      const nextReq: VerificationRequirementRecord = {
        ...target,
        status: nextStatus,
        issuerName:
          nextStatus === 'Verified'
            ? 'Simulated Demo Verifier (Not Live Midnight Proof)'
            : target.issuerName,
        proofSourceLabel:
          nextStatus === 'Verified'
            ? 'Simulated Demo Result (Not Live Midnight Proof)'
            : 'Simulated Demo Failure (Not Verified)',
        networkLabel: 'Demo Mode (Offline — No Live Midnight Network)',
        midnightProofReference: undefined,
        midnightTransactionReference: undefined,
        failureOrReviewReason:
          nextStatus === 'Failed'
            ? note ||
              'Simulated verification failure: credential threshold not satisfied.'
            : undefined,
        updatedAt: now,
      }
      updated = nextReq

      const historyItem: VerificationRequestHistoryItem = {
        id: `vhist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        requestReference: `VREQ-DEMO-${String(prev.verificationHistory.length + 1).padStart(3, '0')}`,
        requirementId: target.id,
        quotationId: target.quotationId,
        tenderReference: target.tenderReference,
        supplierId: target.supplierId,
        requirementName: target.requirementName,
        outcomeStatus: nextStatus,
        requestedAt: now,
        note:
          note ||
          (nextStatus === 'Verified'
            ? 'Simulated proof request passed in frontend demo mode.'
            : 'Simulated proof request failed; retry or inspect credentials.'),
        isSimulatedDemo: true,
      }

      return {
        ...prev,
        verificationRequirements: prev.verificationRequirements.map((r) =>
          r.id === requirementId ? nextReq : r,
        ),
        verificationHistory: [historyItem, ...prev.verificationHistory],
      }
    })

    if (!updated) {
      throw new Error('Unable to update verification requirement.')
    }

    return wrapDemo(updated)
  },

  async getVerificationStatus(requirementId: string) {
    await simulateDelay(100)
    ensureVerificationStoreSynced()
    const found = getProcurementStoreState().verificationRequirements.find(
      (r) => r.id === requirementId,
    )
    return wrapDemo(found?.status ?? 'Not Requested')
  },

  async getVerificationResult(requirementId: string) {
    await simulateDelay(120)
    ensureVerificationStoreSynced()
    const found =
      getProcurementStoreState().verificationRequirements.find(
        (r) => r.id === requirementId,
      ) ?? null
    return wrapDemo(found)
  },

  async getVerificationHistory(supplierId?: string) {
    await simulateDelay(140)
    const { verificationHistory } = getProcurementStoreState()
    const filtered = supplierId
      ? verificationHistory.filter((h) => h.supplierId === supplierId)
      : verificationHistory
    return wrapDemo(filtered)
  },

  async getQuotationCommitment(quotationId: string) {
    await simulateDelay(120)
    ensureVerificationStoreSynced()
    const found =
      getProcurementStoreState().integrityRecords.find(
        (i) => i.quotationId === quotationId,
      ) ?? null
    return wrapDemo(found)
  },

  async verifyQuotationIntegrity(quotationId: string) {
    await simulateDelay(180)
    ensureVerificationStoreSynced()

    let updated: QuotationIntegrityRecord | null = null
    const now = new Date().toISOString()

    updateProcurementStoreState((prev) => ({
      ...prev,
      integrityRecords: prev.integrityRecords.map((rec) => {
        if (rec.quotationId !== quotationId) return rec
        const activeSnapshot = rec.demoModifiedSnapshot ?? rec.originalSnapshot
        const currentLocalHash = computeLocalQuotationHash(
          rec.quotationReference,
          activeSnapshot,
        )
        const isMatch = currentLocalHash === rec.originalLocalHash

        updated = {
          ...rec,
          currentLocalHash,
          integrityStatus: isMatch
            ? 'Intact (Local Hash Match)'
            : 'Tampering Detected (Local Mismatch)',
          checkedAt: now,
        }
        return updated
      }),
    }))

    if (!updated) {
      throw new Error('Quotation integrity record not found.')
    }
    return wrapDemo(updated)
  },

  async simulateTamperingDemo(
    quotationId: string,
    modifiedSnapshot: QuotationSnapshotValues,
  ) {
    await simulateDelay(160)
    ensureVerificationStoreSynced()

    let updated: QuotationIntegrityRecord | null = null
    const now = new Date().toISOString()

    updateProcurementStoreState((prev) => ({
      ...prev,
      integrityRecords: prev.integrityRecords.map((rec) => {
        if (rec.quotationId !== quotationId) return rec
        const currentLocalHash = computeLocalQuotationHash(
          rec.quotationReference,
          modifiedSnapshot,
        )
        const isMatch = currentLocalHash === rec.originalLocalHash
        updated = {
          ...rec,
          demoModifiedSnapshot: { ...modifiedSnapshot },
          currentLocalHash,
          integrityStatus: isMatch
            ? 'Intact (Local Hash Match)'
            : 'Tampering Detected (Local Mismatch)',
          checkedAt: now,
        }
        return updated
      }),
    }))

    if (!updated) {
      throw new Error('Quotation integrity record not found.')
    }
    return wrapDemo(updated)
  },

  async resetTamperingDemo(quotationId: string) {
    await simulateDelay(140)
    ensureVerificationStoreSynced()

    let updated: QuotationIntegrityRecord | null = null
    const now = new Date().toISOString()

    updateProcurementStoreState((prev) => ({
      ...prev,
      integrityRecords: prev.integrityRecords.map((rec) => {
        if (rec.quotationId !== quotationId) return rec
        updated = {
          ...rec,
          demoModifiedSnapshot: null,
          currentLocalHash: rec.originalLocalHash,
          integrityStatus: 'Intact (Local Hash Match)',
          checkedAt: now,
        }
        return updated
      }),
    }))

    if (!updated) {
      throw new Error('Quotation integrity record not found.')
    }
    return wrapDemo(updated)
  },
}
