import type { AuthUser } from '../types/auth'
import type { ProcurementActivityItem } from '../types/procurement'
import type {
  QuotationFormValues,
  QuotationRecord,
} from '../types/quotation'
import type { Tender } from '../types/tender'
import { calculateQuotationPricing } from '../utils/quotationCalculations'
import {
  getProcurementStoreState,
  updateProcurementStoreState,
} from './mockProcurementStore'

function simulateDelay(ms = 180): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

/**
 * Temporary in-memory browser session File storage.
 * Actual binary files are never persisted to localStorage.
 */
const sessionDocumentFiles = new Map<string, File>()

export function registerSessionDocumentFile(docId: string, file: File): void {
  sessionDocumentFiles.set(docId, file)
}

export function getSessionDocumentFile(docId: string): File | undefined {
  return sessionDocumentFiles.get(docId)
}

export function removeSessionDocumentFile(docId: string): void {
  sessionDocumentFiles.delete(docId)
}

function generateNextQuotationRef(existing: QuotationRecord[]): string {
  const maxNum = existing.reduce((max, q) => {
    const match = q.quotationReference.match(/QT-2026-(\d+)/)
    const parsed = match ? Number.parseInt(match[1], 10) : 0
    return Number.isNaN(parsed) ? max : Math.max(max, parsed)
  }, 0)
  return `QT-2026-${String(maxNum + 1).padStart(3, '0')}`
}

function generateNextSubmissionRef(
  tenderRef: string,
  existingForTender: QuotationRecord[],
): { submissionReference: string; anonymousLabel: string } {
  const suffix = tenderRef.replace('FT-2026-', 'FT')
  const count = existingForTender.filter((q) => q.status !== 'Draft').length + 1
  const padded = String(count).padStart(2, '0')
  return {
    submissionReference: `SUB-${suffix}-${padded}`,
    anonymousLabel: `Anonymous Supplier ${padded}`,
  }
}

function isTenderPreDeadline(deadline: string): boolean {
  const ms = new Date(deadline).getTime()
  return Number.isNaN(ms) ? true : ms > Date.now()
}

/* ============================================================================
 * Buyer-facing queries (exclude unsubmitted supplier Drafts)
 * ============================================================================ */

export async function getAllQuotations(): Promise<QuotationRecord[]> {
  await simulateDelay(150)
  const { quotations } = getProcurementStoreState()
  return quotations
    .filter((quotation) => quotation.status !== 'Draft')
    .sort(
      (a, b) =>
        new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime(),
    )
}

export async function getQuotationsByTenderId(
  tenderId: string,
): Promise<QuotationRecord[]> {
  await simulateDelay(140)
  const { quotations } = getProcurementStoreState()
  return quotations
    .filter(
      (quotation) =>
        quotation.tenderId === tenderId && quotation.status !== 'Draft',
    )
    .sort(
      (a, b) =>
        new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime(),
    )
}

export async function getQuotationById(
  id: string,
): Promise<QuotationRecord | null> {
  await simulateDelay(120)
  const { quotations } = getProcurementStoreState()
  const found = quotations.find((quotation) => quotation.id === id)
  if (!found || found.status === 'Draft') {
    return null
  }
  return found
}

/* ============================================================================
 * Supplier-facing queries & mutations (scoped strictly by supplierId)
 * ============================================================================ */

export async function getSupplierQuotations(
  supplierId: string,
): Promise<QuotationRecord[]> {
  await simulateDelay(150)
  const { quotations } = getProcurementStoreState()
  return quotations
    .filter((quotation) => quotation.supplierId === supplierId)
    .sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )
}

export async function getSupplierQuotationById(
  id: string,
  supplierId: string,
): Promise<{ quotation: QuotationRecord | null; accessDenied: boolean }> {
  await simulateDelay(140)
  const { quotations } = getProcurementStoreState()
  const found = quotations.find((quotation) => quotation.id === id)
  if (!found) {
    return { quotation: null, accessDenied: false }
  }
  if (found.supplierId !== supplierId) {
    return { quotation: null, accessDenied: true }
  }
  return { quotation: found, accessDenied: false }
}

function countActiveSubmissionsForTender(
  quotations: QuotationRecord[],
  tenderId: string,
): number {
  return quotations.filter(
    (q) =>
      q.tenderId === tenderId &&
      q.status !== 'Draft' &&
      q.status !== 'Withdrawn',
  ).length
}

function buildQuotationRecordFromForm(
  tender: Tender,
  supplier: AuthUser,
  values: QuotationFormValues,
  existing: QuotationRecord | null,
  allQuotations: QuotationRecord[],
  submitNow: boolean,
): QuotationRecord {
  const now = new Date().toISOString()
  const pricing = calculateQuotationPricing(
    values.items,
    Number(values.taxRatePercent) || 0,
    Number(values.discountAmount) || 0,
  )

  const tenderQuotations = allQuotations.filter((q) => q.tenderId === tender.id)
  const preDeadline = isTenderPreDeadline(tender.submissionDeadline)

  const quotationReference =
    existing?.quotationReference ?? generateNextQuotationRef(allQuotations)

  let submissionReference = existing?.submissionReference ?? ''
  let anonymousLabel = existing?.anonymousLabel ?? ''

  if (submitNow && !submissionReference) {
    const refs = generateNextSubmissionRef(tender.reference, tenderQuotations)
    submissionReference = refs.submissionReference
    anonymousLabel = refs.anonymousLabel
  }

  return {
    id: existing?.id ?? `quot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    quotationReference,
    tenderId: tender.id,
    tenderReference: tender.reference,
    tenderTitle: tender.title,
    purchasingOrganization: tender.organizationName,
    supplierId: supplier.id,
    submissionReference: submitNow ? submissionReference : 'DRAFT-UNSUBMITTED',
    anonymousLabel: submitNow ? anonymousLabel : 'Draft (Supplier Private)',
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    submittedAt: submitNow ? now : '',
    tenderDeadline: tender.submissionDeadline,
    documentStatus: submitNow
      ? preDeadline
        ? 'Sealed Pre-Deadline'
        : 'Package Uploaded'
      : 'Draft Incomplete',
    status: submitNow ? (preDeadline ? 'Sealed' : 'Submitted') : 'Draft',
    verificationStatus: submitNow ? 'Pending Midnight Proof' : 'Not Submitted',
    isSealedPreDeadline: submitNow ? preDeadline : true,
    supplierInfo: { ...values.supplierInfo },
    items: values.items.map((item) => ({ ...item })),
    pricing,
    deliveryTerms: { ...values.deliveryTerms },
    documents: values.documents.map((doc) => ({ ...doc })),
    eligibilityDeclarations: { ...values.eligibilityDeclarations },
    progress: {
      draftCreated: true,
      quotationSubmitted: submitNow,
      deadlineReached: !preDeadline,
      aiDocumentAnalysis: false,
      midnightVerification: false,
      tenderEvaluation: false,
      supplierSelection: false,
      contractAward: false,
      paymentSettlement: false,
    },
  }
}

export async function createQuotationDraft(
  tender: Tender,
  supplier: AuthUser,
  values: QuotationFormValues,
): Promise<QuotationRecord> {
  await simulateDelay(240)
  let saved: QuotationRecord | null = null

  updateProcurementStoreState((prev) => {
    const existingActiveOrDraft = prev.quotations.find(
      (q) =>
        q.tenderId === tender.id &&
        q.supplierId === supplier.id &&
        q.status !== 'Withdrawn',
    )
    if (existingActiveOrDraft && existingActiveOrDraft.status !== 'Draft') {
      throw new Error(
        'You already have an active submitted quotation for this tender.',
      )
    }

    const record = buildQuotationRecordFromForm(
      tender,
      supplier,
      values,
      existingActiveOrDraft ?? null,
      prev.quotations,
      false,
    )
    saved = record

    const nextQuotations = existingActiveOrDraft
      ? prev.quotations.map((q) => (q.id === record.id ? record : q))
      : [record, ...prev.quotations]

    return {
      ...prev,
      quotations: nextQuotations,
    }
  })

  if (!saved) {
    throw new Error('Unable to save quotation draft.')
  }
  return saved
}

export async function updateQuotationDraft(
  id: string,
  supplierId: string,
  values: QuotationFormValues,
): Promise<QuotationRecord> {
  await simulateDelay(220)
  const state = getProcurementStoreState()
  const existing = state.quotations.find((q) => q.id === id)
  if (!existing) {
    throw new Error('Quotation draft not found.')
  }
  if (existing.supplierId !== supplierId) {
    throw new Error('Access denied: you do not own this quotation draft.')
  }
  if (existing.status !== 'Draft') {
    throw new Error(
      'Demo workflow rule: Submitted quotations cannot be edited.',
    )
  }

  const tender = state.tenders.find((t) => t.id === existing.tenderId)
  if (!tender) {
    throw new Error('Associated tender not found.')
  }

  let updated: QuotationRecord | null = null
  updateProcurementStoreState((prev) => {
    const nextRecord = buildQuotationRecordFromForm(
      tender,
      {
        id: supplierId,
        fullName: values.supplierInfo.contactPerson,
        email: values.supplierInfo.contactEmail,
        phone: values.supplierInfo.contactPhone,
        role: 'supplier',
        organizationName: values.supplierInfo.organizationName,
        organizationType: '',
        registrationNumber: values.supplierInfo.registrationNumber,
        country: 'Sri Lanka',
        organizationAddress: values.supplierInfo.businessAddress,
        isDemoAccount: true,
        createdAt: existing.createdAt,
      },
      values,
      existing,
      prev.quotations,
      false,
    )
    updated = nextRecord

    return {
      ...prev,
      quotations: prev.quotations.map((q) =>
        q.id === id ? nextRecord : q,
      ),
    }
  })

  if (!updated) {
    throw new Error('Failed to update draft quotation.')
  }
  return updated
}

export async function submitQuotation(
  tender: Tender,
  supplier: AuthUser,
  values: QuotationFormValues,
  existingDraftId?: string,
): Promise<QuotationRecord> {
  await simulateDelay(280)

  if (tender.status !== 'Open') {
    throw new Error(
      `Submissions are closed: this tender is currently ${tender.status}.`,
    )
  }
  if (!isTenderPreDeadline(tender.submissionDeadline)) {
    throw new Error('The submission deadline for this tender has passed.')
  }

  let submitted: QuotationRecord | null = null

  updateProcurementStoreState((prev) => {
    const duplicateSubmitted = prev.quotations.find(
      (q) =>
        q.tenderId === tender.id &&
        q.supplierId === supplier.id &&
        q.status !== 'Draft' &&
        q.status !== 'Withdrawn',
    )
    if (duplicateSubmitted) {
      throw new Error(
        'Duplicate submission blocked in demo workflow: you already have an active quotation for this tender.',
      )
    }

    const existingDraft = existingDraftId
      ? prev.quotations.find(
          (q) =>
            q.id === existingDraftId &&
            q.supplierId === supplier.id &&
            q.status === 'Draft',
        ) ?? null
      : prev.quotations.find(
          (q) =>
            q.tenderId === tender.id &&
            q.supplierId === supplier.id &&
            q.status === 'Draft',
        ) ?? null

    const record = buildQuotationRecordFromForm(
      tender,
      supplier,
      values,
      existingDraft,
      prev.quotations,
      true,
    )
    submitted = record

    const nextQuotations = existingDraft
      ? prev.quotations.map((q) => (q.id === existingDraft.id ? record : q))
      : [record, ...prev.quotations]

    const activeCount = countActiveSubmissionsForTender(nextQuotations, tender.id)

    const nextTenders = prev.tenders.map((t) =>
      t.id === tender.id
        ? {
            ...t,
            quotationCount: activeCount,
            updatedAt: record.submittedAt,
            progress: {
              ...t.progress,
              quotationsReceived: activeCount > 0,
            },
          }
        : t,
    )

    const activity: ProcurementActivityItem = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenderId: tender.id,
      tenderReference: tender.reference,
      type: 'quotation_received',
      title: 'Sealed supplier quotation received',
      description: `Submission ${record.submissionReference} received for ${tender.title} (details hidden pre-deadline in buyer UI).`,
      timestamp: record.submittedAt,
      actorLabel: record.anonymousLabel,
    }

    return {
      ...prev,
      tenders: nextTenders,
      quotations: nextQuotations,
      activities: [activity, ...prev.activities],
    }
  })

  if (!submitted) {
    throw new Error('Unable to submit quotation.')
  }
  return submitted
}

export async function deleteQuotationDraft(
  id: string,
  supplierId: string,
): Promise<void> {
  await simulateDelay(180)
  const existing = getProcurementStoreState().quotations.find(
    (q) => q.id === id,
  )
  if (!existing) {
    throw new Error('Quotation draft not found.')
  }
  if (existing.supplierId !== supplierId) {
    throw new Error('Access denied: you do not own this draft.')
  }
  if (existing.status !== 'Draft') {
    throw new Error('Only Draft quotations can be deleted.')
  }

  for (const doc of existing.documents) {
    sessionDocumentFiles.delete(doc.id)
  }

  updateProcurementStoreState((prev) => ({
    ...prev,
    quotations: prev.quotations.filter((q) => q.id !== id),
  }))
}

export async function withdrawQuotation(
  id: string,
  supplierId: string,
): Promise<QuotationRecord> {
  await simulateDelay(200)
  const state = getProcurementStoreState()
  const existing = state.quotations.find((q) => q.id === id)
  if (!existing) {
    throw new Error('Quotation not found.')
  }
  if (existing.supplierId !== supplierId) {
    throw new Error('Access denied: you do not own this quotation.')
  }
  if (
    !['Submitted', 'Sealed', 'Verification Pending'].includes(existing.status)
  ) {
    throw new Error(
      `Cannot withdraw a quotation in ${existing.status} status.`,
    )
  }
  if (!isTenderPreDeadline(existing.tenderDeadline)) {
    throw new Error(
      'Withdrawal is not permitted after the tender submission deadline.',
    )
  }

  let withdrawnRecord: QuotationRecord | null = null
  const now = new Date().toISOString()

  updateProcurementStoreState((prev) => {
    const nextQuotations = prev.quotations.map((q) => {
      if (q.id !== id) {
        return q
      }
      withdrawnRecord = {
        ...q,
        status: 'Withdrawn',
        verificationStatus: 'Withdrawn',
        updatedAt: now,
      }
      return withdrawnRecord
    })

    const activeCount = countActiveSubmissionsForTender(
      nextQuotations,
      existing.tenderId,
    )

    const nextTenders = prev.tenders.map((t) =>
      t.id === existing.tenderId
        ? {
            ...t,
            quotationCount: activeCount,
            progress: {
              ...t.progress,
              quotationsReceived: activeCount > 0,
            },
          }
        : t,
    )

    return {
      ...prev,
      quotations: nextQuotations,
      tenders: nextTenders,
    }
  })

  if (!withdrawnRecord) {
    throw new Error('Unable to withdraw quotation.')
  }
  return withdrawnRecord
}
