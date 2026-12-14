import type { ProcurementActivityItem } from '../types/procurement'
import type { Tender, TenderFormValues } from '../types/tender'
import {
  getProcurementStoreState,
  updateProcurementStoreState,
} from './mockProcurementStore'

function simulateDelay(ms = 220): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function generateNextTenderReference(existingTenders: Tender[]): string {
  const maxNumber = existingTenders.reduce((highest, tender) => {
    const match = tender.reference.match(/FT-2026-(\d+)/)
    const parsed = match ? Number.parseInt(match[1], 10) : 0
    return Number.isNaN(parsed) ? highest : Math.max(highest, parsed)
  }, 0)
  return `FT-2026-${String(maxNumber + 1).padStart(3, '0')}`
}

function createActivity(
  tender: Tender,
  type: ProcurementActivityItem['type'],
  title: string,
  description: string,
  actorLabel: string,
): ProcurementActivityItem {
  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tenderId: tender.id,
    tenderReference: tender.reference,
    type,
    title,
    description,
    timestamp: new Date().toISOString(),
    actorLabel,
  }
}

export async function getTenders(): Promise<Tender[]> {
  await simulateDelay(160)
  const { tenders } = getProcurementStoreState()
  return [...tenders].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )
}

/**
 * Returns only published, open tenders whose submission deadline has not elapsed.
 * Used by the Supplier Browse Tenders workflow so Drafts and Cancelled tenders stay hidden.
 */
export async function getAvailableTenders(): Promise<Tender[]> {
  await simulateDelay(160)
  const nowMs = Date.now()
  const { tenders } = getProcurementStoreState()
  return tenders
    .filter((tender) => {
      if (tender.status !== 'Open') return false
      const deadlineMs = Date.parse(tender.submissionDeadline)
      return Number.isNaN(deadlineMs) || deadlineMs > nowMs
    })
    .sort(
      (a, b) =>
        new Date(a.submissionDeadline).getTime() -
        new Date(b.submissionDeadline).getTime(),
    )
}

export async function getTenderById(id: string): Promise<Tender | null> {
  await simulateDelay(140)
  const { tenders } = getProcurementStoreState()
  return tenders.find((tender) => tender.id === id) ?? null
}

export async function getProcurementActivities(): Promise<
  ProcurementActivityItem[]
> {
  await simulateDelay(140)
  const { activities } = getProcurementStoreState()
  return [...activities].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  )
}

export async function createTender(
  values: TenderFormValues,
  publishNow: boolean,
): Promise<Tender> {
  await simulateDelay(260)

  const now = new Date().toISOString()
  let createdTender: Tender | null = null

  updateProcurementStoreState((prev) => {
    const reference = generateNextTenderReference(prev.tenders)
    const id = `tender-${reference.toLowerCase()}-${Date.now()}`

    const tender: Tender = {
      id,
      reference,
      title: values.title.trim(),
      category: values.category || 'Other',
      organizationName: values.organizationName.trim(),
      department: values.department.trim(),
      description: values.description.trim(),
      contactPerson: values.contactPerson.trim(),
      contactEmail: values.contactEmail.trim(),
      items: values.items.map((item) => ({ ...item })),
      maxBudget: Number(values.maxBudget),
      currency: 'LKR',
      submissionDeadline: values.submissionDeadline,
      expectedDeliveryDate: values.expectedDeliveryDate,
      deliveryLocation: values.deliveryLocation.trim(),
      paymentTerms: values.paymentTerms.trim(),
      commercialConditions: values.commercialConditions.trim(),
      eligibilityRequirements: {
        ...values.eligibilityRequirements,
        requiredCertifications: [
          ...values.eligibilityRequirements.requiredCertifications,
        ],
        supportingDocuments: [
          ...values.eligibilityRequirements.supportingDocuments,
        ],
      },
      evaluationCriteria: {
        ...values.evaluationCriteria,
        rulesLockedInDemo: publishNow,
        futureWeightedScoringPreview: {
          ...values.evaluationCriteria.futureWeightedScoringPreview,
        },
      },
      status: publishNow ? 'Open' : 'Draft',
      createdAt: now,
      updatedAt: now,
      publishedAt: publishNow ? now : undefined,
      quotationCount: 0,
      progress: {
        draftCreated: true,
        tenderPublished: publishNow,
        quotationsReceived: false,
        submissionClosed: false,
        evaluationCompleted: false,
        supplierAwarded: false,
        paymentSecured: false,
        deliveryCompleted: false,
      },
    }

    createdTender = tender

    const activity = publishNow
      ? createActivity(
        tender,
        'tender_published',
        'New tender published',
        `${tender.title} (${tender.reference}) was published for supplier quotations.`,
        `${tender.contactPerson} (${tender.organizationName})`,
      )
      : createActivity(
        tender,
        'tender_created',
        'Draft tender created',
        `${tender.title} (${tender.reference}) saved as draft.`,
        `${tender.contactPerson} (${tender.organizationName})`,
      )

    return {
      ...prev,
      tenders: [tender, ...prev.tenders],
      activities: [activity, ...prev.activities],
    }
  })

  if (!createdTender) {
    throw new Error('Failed to create tender in mock store.')
  }

  return createdTender
}

export async function updateTender(
  id: string,
  values: TenderFormValues,
): Promise<Tender> {
  await simulateDelay(240)

  const existing = getProcurementStoreState().tenders.find((t) => t.id === id)
  if (!existing) {
    throw new Error('Tender not found.')
  }
  if (existing.status !== 'Draft') {
    throw new Error(
      'Demo workflow rule: Only tenders in Draft status can be edited.',
    )
  }

  let updatedTender: Tender | null = null
  const now = new Date().toISOString()

  updateProcurementStoreState((prev) => ({
    ...prev,
    tenders: prev.tenders.map((tender) => {
      if (tender.id !== id) {
        return tender
      }
      updatedTender = {
        ...tender,
        title: values.title.trim(),
        category: values.category || 'Other',
        organizationName: values.organizationName.trim(),
        department: values.department.trim(),
        description: values.description.trim(),
        contactPerson: values.contactPerson.trim(),
        contactEmail: values.contactEmail.trim(),
        items: values.items.map((item) => ({ ...item })),
        maxBudget: Number(values.maxBudget),
        submissionDeadline: values.submissionDeadline,
        expectedDeliveryDate: values.expectedDeliveryDate,
        deliveryLocation: values.deliveryLocation.trim(),
        paymentTerms: values.paymentTerms.trim(),
        commercialConditions: values.commercialConditions.trim(),
        eligibilityRequirements: {
          ...values.eligibilityRequirements,
          requiredCertifications: [
            ...values.eligibilityRequirements.requiredCertifications,
          ],
          supportingDocuments: [
            ...values.eligibilityRequirements.supportingDocuments,
          ],
        },
        evaluationCriteria: {
          ...values.evaluationCriteria,
          futureWeightedScoringPreview: {
            ...values.evaluationCriteria.futureWeightedScoringPreview,
          },
        },
        updatedAt: now,
      }
      return updatedTender
    }),
  }))

  if (!updatedTender) {
    throw new Error('Failed to update draft tender.')
  }

  return updatedTender
}

export async function publishTender(id: string): Promise<Tender> {
  await simulateDelay(220)

  const existing = getProcurementStoreState().tenders.find((t) => t.id === id)
  if (!existing) {
    throw new Error('Tender not found.')
  }
  if (existing.status !== 'Draft') {
    throw new Error('Only Draft tenders can be published.')
  }

  let publishedTender: Tender | null = null
  const now = new Date().toISOString()

  updateProcurementStoreState((prev) => {
    const nextTenders = prev.tenders.map((tender) => {
      if (tender.id !== id) {
        return tender
      }
      publishedTender = {
        ...tender,
        status: 'Open',
        publishedAt: now,
        updatedAt: now,
        evaluationCriteria: {
          ...tender.evaluationCriteria,
          rulesLockedInDemo: true,
        },
        progress: {
          ...tender.progress,
          tenderPublished: true,
        },
      }
      return publishedTender
    })

    const activity = publishedTender
      ? createActivity(
        publishedTender,
        'tender_published',
        'Tender published from draft',
        `${(publishedTender as Tender).title} (${(publishedTender as Tender).reference}) is now open for confidential quotations.`,
        `${existing.contactPerson} (${existing.organizationName})`,
      )
      : null

    return {
      ...prev,
      tenders: nextTenders,
      activities: activity ? [activity, ...prev.activities] : prev.activities,
    }
  })

  if (!publishedTender) {
    throw new Error('Failed to publish tender.')
  }

  return publishedTender
}

export async function duplicateTenderAsDraft(id: string): Promise<Tender> {
  await simulateDelay(220)

  const source = getProcurementStoreState().tenders.find((t) => t.id === id)
  if (!source) {
    throw new Error('Source tender not found.')
  }

  const now = new Date().toISOString()
  let duplicated: Tender | null = null

  updateProcurementStoreState((prev) => {
    const reference = generateNextTenderReference(prev.tenders)
    const copy: Tender = {
      ...source,
      id: `tender-${reference.toLowerCase()}-${Date.now()}`,
      reference,
      title: `${source.title} (Copy)`,
      status: 'Draft',
      createdAt: now,
      updatedAt: now,
      publishedAt: undefined,
      quotationCount: 0,
      evaluationCriteria: {
        ...source.evaluationCriteria,
        rulesLockedInDemo: false,
      },
      progress: {
        draftCreated: true,
        tenderPublished: false,
        quotationsReceived: false,
        submissionClosed: false,
        evaluationCompleted: false,
        supplierAwarded: false,
        paymentSecured: false,
        deliveryCompleted: false,
      },
    }

    duplicated = copy

    const activity = createActivity(
      copy,
      'tender_created',
      'Tender duplicated as draft',
      `Created draft ${copy.reference} from ${source.reference}.`,
      `${copy.contactPerson} (${copy.organizationName})`,
    )

    return {
      ...prev,
      tenders: [copy, ...prev.tenders],
      activities: [activity, ...prev.activities],
    }
  })

  if (!duplicated) {
    throw new Error('Failed to duplicate tender.')
  }

  return duplicated
}

export async function deleteDraft(id: string): Promise<void> {
  await simulateDelay(200)

  const existing = getProcurementStoreState().tenders.find((t) => t.id === id)
  if (!existing) {
    throw new Error('Tender not found.')
  }
  if (existing.status !== 'Draft') {
    throw new Error('Only Draft tenders can be deleted.')
  }

  updateProcurementStoreState((prev) => ({
    ...prev,
    tenders: prev.tenders.filter((tender) => tender.id !== id),
    activities: prev.activities.filter((act) => act.tenderId !== id),
  }))
}

export async function cancelTender(id: string): Promise<Tender> {
  await simulateDelay(220)

  const existing = getProcurementStoreState().tenders.find((t) => t.id === id)
  if (!existing) {
    throw new Error('Tender not found.')
  }
  if (
    existing.status === 'Completed' ||
    existing.status === 'Cancelled' ||
    existing.status === 'Awarded'
  ) {
    throw new Error(`Cannot cancel a tender in ${existing.status} status.`)
  }

  let cancelledTender: Tender | null = null
  const now = new Date().toISOString()

  updateProcurementStoreState((prev) => {
    const nextTenders = prev.tenders.map((tender) => {
      if (tender.id !== id) {
        return tender
      }
      cancelledTender = {
        ...tender,
        status: 'Cancelled',
        updatedAt: now,
      }
      return cancelledTender
    })

    const activity = cancelledTender
      ? createActivity(
        cancelledTender,
        'tender_cancelled',
        'Tender cancelled',
        `${existing.title} (${existing.reference}) was cancelled in the buyer demo workflow.`,
        `${existing.contactPerson} (${existing.organizationName})`,
      )
      : null

    return {
      ...prev,
      tenders: nextTenders,
      activities: activity ? [activity, ...prev.activities] : prev.activities,
    }
  })

  if (!cancelledTender) {
    throw new Error('Failed to cancel tender.')
  }

  return cancelledTender
}

/**
 * Frontend demo helper: simulates submission deadline closing on an Open tender
 * so authorized buyers can preview post-deadline AI Document Review & Comparison.
 */
export async function closeTenderForDemoEvaluation(
  id: string,
): Promise<Tender> {
  await simulateDelay(240)

  const existing = getProcurementStoreState().tenders.find((t) => t.id === id)
  if (!existing) {
    throw new Error('Tender not found.')
  }

  let updatedTender: Tender | null = null
  const now = new Date().toISOString()

  updateProcurementStoreState((prev) => {
    const nextTenders = prev.tenders.map((tender) => {
      if (tender.id !== id) return tender
      updatedTender = {
        ...tender,
        status: 'Under Evaluation',
        updatedAt: now,
        progress: {
          ...tender.progress,
          submissionClosed: true,
        },
      }
      return updatedTender
    })

    const nextQuotations = prev.quotations.map((q) => {
      if (q.tenderId !== id || q.status === 'Draft') {
        return q
      }
      return {
        ...q,
        isSealedPreDeadline: false,
        documentStatus: 'Package Uploaded' as const,
        status: q.status === 'Sealed' ? ('Awaiting Review' as const) : q.status,
        progress: {
          ...q.progress,
          deadlineReached: true,
        },
      }
    })

    const activity = updatedTender
      ? createActivity(
        updatedTender,
        'deadline_reached',
        'Demo deadline closed for evaluation',
        `Submission window closed in demo mode for ${existing.reference} to unlock post-deadline AI review and comparison.`,
        `${existing.contactPerson} (Demo Control)`,
      )
      : null

    return {
      ...prev,
      tenders: nextTenders,
      quotations: nextQuotations,
      activities: activity ? [activity, ...prev.activities] : prev.activities,
    }
  })

  if (!updatedTender) {
    throw new Error('Unable to close tender for evaluation.')
  }

  return updatedTender
}

export async function executeDemoTenderClosure(
  id: string,
  options: {
    simulateOutcome?: 'CLOSED' | 'RECONCILIATION_REQUIRED' | 'INCONSISTENT'
    nowMs?: number
  } = {},
): Promise<Tender> {
  await simulateDelay(280)

  const state = getProcurementStoreState()
  const existing = state.tenders.find((t) => t.id === id)
  if (!existing) {
    throw new Error('Tender not found.')
  }
  if (existing.status === 'Draft' || existing.status === 'Cancelled') {
    throw new Error(
      `Cannot execute tender closure for a ${existing.status} tender.`,
    )
  }

  const nowMs = options.nowMs ?? Date.now()
  const deadlineMs = Date.parse(existing.submissionDeadline)
  if (Number.isNaN(deadlineMs) || deadlineMs > nowMs) {
    throw new Error(
      'Demo closure is disabled until the tender submission deadline has passed.',
    )
  }

  if (
    existing.closureState === 'NO_BIDS' ||
    (existing.frozenBidSet && existing.closureState === 'CLOSED')
  ) {
    throw new Error(
      'Tender closure is already finalized for this tender.',
    )
  }

  const outcome = options.simulateOutcome ?? 'CLOSED'
  const nowIso = new Date(nowMs).toISOString()

  const tenderQuotes = state.quotations.filter((q) => q.tenderId === id)
  const acceptedQuotes = tenderQuotes
    .filter((q) => q.status !== 'Draft' && q.status !== 'Withdrawn')
    .sort((a, b) => {
      const aTime = Date.parse(a.submittedAt || a.createdAt)
      const bTime = Date.parse(b.submittedAt || b.createdAt)
      if (!Number.isNaN(aTime) && !Number.isNaN(bTime) && aTime !== bTime) {
        return aTime - bTime
      }
      return a.quotationReference.localeCompare(b.quotationReference)
    })
  const excludedDraftCount = tenderQuotes.filter(
    (q) => q.status === 'Draft',
  ).length

  const terminalOutcome =
    outcome === 'CLOSED' && acceptedQuotes.length === 0 ? 'NO_BIDS' : outcome

  let updatedTender: Tender | null = null

  updateProcurementStoreState((prev) => {
    const nextTenders = prev.tenders.map((tender) => {
      if (tender.id !== id) return tender

      if (terminalOutcome === 'RECONCILIATION_REQUIRED') {
        updatedTender = {
          ...tender,
          closureState: 'RECONCILIATION_REQUIRED',
          closureUpdatedAt: nowIso,
          closureError:
            'Simulated unresolved anchor operation requires reconciliation before frozen bid set can finalize.',
          acceptedBidCount: acceptedQuotes.length,
          excludedDraftCount,
          updatedAt: nowIso,
        }
        return updatedTender
      }

      if (terminalOutcome === 'INCONSISTENT') {
        updatedTender = {
          ...tender,
          closureState: 'INCONSISTENT',
          closureUpdatedAt: nowIso,
          closureError:
            'Simulated closure verification check failed (INCONSISTENT). Review readiness prerequisites and retry.',
          acceptedBidCount: acceptedQuotes.length,
          excludedDraftCount,
          updatedAt: nowIso,
        }
        return updatedTender
      }

      if (terminalOutcome === 'NO_BIDS') {
        updatedTender = {
          ...tender,
          status: 'Closed',
          closureState: 'NO_BIDS',
          closureUpdatedAt: nowIso,
          closureError: null,
          acceptedBidCount: 0,
          excludedDraftCount,
          frozenBidSet: null,
          updatedAt: nowIso,
          progress: {
            ...tender.progress,
            submissionClosed: true,
          },
        }
        return updatedTender
      }

      updatedTender = {
        ...tender,
        status: 'Closed',
        closureState: 'CLOSED',
        closureUpdatedAt: nowIso,
        closureError: null,
        acceptedBidCount: acceptedQuotes.length,
        excludedDraftCount,
        frozenBidSet: `DEMO-SIMULATED-FROZEN-SET-${tender.reference}-${acceptedQuotes.length}BIDS`,
        updatedAt: nowIso,
        progress: {
          ...tender.progress,
          submissionClosed: true,
        },
      }
      return updatedTender
    })

    const nextQuotations =
      terminalOutcome === 'CLOSED' || terminalOutcome === 'NO_BIDS'
        ? prev.quotations.map((q) => {
          if (q.tenderId !== id || q.status === 'Draft') {
            return q
          }
          return {
            ...q,
            isSealedPreDeadline: false,
            documentStatus: 'Package Uploaded' as const,
            status:
              q.status === 'Sealed' ? ('Awaiting Review' as const) : q.status,
            progress: {
              ...q.progress,
              deadlineReached: true,
            },
          }
        })
        : prev.quotations

    const activity =
      updatedTender &&
      (terminalOutcome === 'CLOSED' || terminalOutcome === 'NO_BIDS')
        ? createActivity(
            updatedTender,
            'deadline_reached',
            terminalOutcome === 'NO_BIDS'
              ? 'Demo tender closed (NO_BIDS)'
              : 'Demo tender closure completed',
            terminalOutcome === 'NO_BIDS'
              ? `${existing.reference} reached terminal NO_BIDS state after deadline with 0 accepted bids (Demo Simulation).`
              : `${existing.reference} closed after deadline with ${acceptedQuotes.length} accepted bid(s) ordered by submission sequence (Demo Simulation).`,
            `${existing.contactPerson} (Demo Simulation)`,
          )
        : null

    return {
      ...prev,
      tenders: nextTenders,
      quotations: nextQuotations,
      activities: activity ? [activity, ...prev.activities] : prev.activities,
    }
  })

  if (!updatedTender) {
    throw new Error('Unable to execute demo tender closure.')
  }

  return updatedTender
}

export async function resetDemoTenderClosureState(id: string): Promise<Tender> {
  await simulateDelay(160)
  const nowIso = new Date().toISOString()
  let updatedTender: Tender | null = null

  updateProcurementStoreState((prev) => ({
    ...prev,
    tenders: prev.tenders.map((tender) => {
      if (tender.id !== id) return tender
      const deadlineMs = Date.parse(tender.submissionDeadline)
      const isPast = !Number.isNaN(deadlineMs) && deadlineMs <= Date.now()
      updatedTender = {
        ...tender,
        status: 'Open',
        closureState: isPast ? 'READY' : 'NOT_READY',
        closureUpdatedAt: nowIso,
        closureError: null,
        frozenBidSet: null,
        acceptedBidCount: null,
        excludedDraftCount: null,
        updatedAt: nowIso,
        progress: {
          ...tender.progress,
          submissionClosed: false,
        },
      }
      return updatedTender
    }),
  }))

  if (!updatedTender) {
    throw new Error('Tender not found.')
  }

  return updatedTender
}
