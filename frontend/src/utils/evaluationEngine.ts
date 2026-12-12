import type { DocumentAnalysisRecord } from '../types/analysis'
import type {
  BackendEvaluationStatus,
  ComplianceCheckOutcome,
  CriterionEvaluationDetail,
  EvaluationAuditEvent,
  EvaluationReadinessChecklist,
  ExcludedSubmissionSummary,
  SupplierEvaluationRow,
  TenderEvaluationResult,
} from '../types/evaluation'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import type {
  QuotationIntegrityRecord,
  VerificationRequirementRecord,
} from '../types/verification'
import { evaluateAggregateVerificationStatus } from './eligibilityMatcher'
import { formatLkr } from './tenderFormatters'

export interface EvaluationEngineInput {
  tender: Tender
  quotations: QuotationRecord[]
  analysisRecords: DocumentAnalysisRecord[]
  verificationRequirements: VerificationRequirementRecord[]
  integrityRecords: QuotationIntegrityRecord[]
  auditTrail: EvaluationAuditEvent[]
  reviewerIdentity: string
}

function getEffectiveNumeric(
  analysis: DocumentAnalysisRecord | undefined,
  key: string,
  fallback: number,
): number {
  const field = analysis?.extractedFields.find((f) => f.key === key)
  const raw = field ? field.reviewedValue ?? field.originalExtractedValue : null
  if (raw === null || raw === '') return fallback
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Deterministic frontend demonstration evaluation engine (Lowest Qualified Price).
 * Computes qualification and ranking directly from tender rules, quotation values,
 * human-reviewed AI analysis status, eligibility verification and integrity checks.
 * Never hardcodes a winner and never lets AI confidence scores override rules.
 */
export function evaluateTenderSubmissions({
  tender,
  quotations,
  analysisRecords,
  verificationRequirements,
  integrityRecords,
  auditTrail,
  reviewerIdentity,
}: EvaluationEngineInput): TenderEvaluationResult {
  const tenderQuotations = quotations.filter((q) => q.tenderId === tender.id)
  const isClosureIncomplete =
    Boolean(tender.closureState && tender.closureState !== 'CLOSED') ||
    !tender.progress.submissionClosed
  const isPreDeadlineLocked =
    tender.status === 'Open' ||
    tender.status === 'Draft' ||
    tender.status === 'Cancelled' ||
    isClosureIncomplete ||
    tenderQuotations.some(
      (q) => q.status !== 'Draft' && q.status !== 'Withdrawn' && q.isSealedPreDeadline,
    )

  const excludedSubmissions: ExcludedSubmissionSummary[] = []
  const validSubmissions: QuotationRecord[] = []
  const seenQuotationIds = new Set<string>()
  const seenSupplierIds = new Set<string>()
  const seenSubmissionSequences = new Set<number>()

  for (const quotation of tenderQuotations) {
    if (quotation.status === 'Draft') {
      continue
    }
    if (quotation.status === 'Withdrawn') {
      excludedSubmissions.push({
        quotationId: quotation.id,
        quotationReference: quotation.quotationReference,
        submissionReference: quotation.submissionReference,
        reason: 'Withdrawn by supplier prior to deadline',
      })
      continue
    }
    if (seenQuotationIds.has(quotation.id)) {
      excludedSubmissions.push({
        quotationId: quotation.id,
        quotationReference: quotation.quotationReference,
        submissionReference: quotation.submissionReference,
        reason: 'Rejected: duplicate quotation identity detected',
      })
      continue
    }
    if (seenSupplierIds.has(quotation.supplierId)) {
      excludedSubmissions.push({
        quotationId: quotation.id,
        quotationReference: quotation.quotationReference,
        submissionReference: quotation.submissionReference,
        reason: 'Rejected: duplicate supplier quotation on the same tender',
      })
      continue
    }
    if (
      typeof quotation.submissionSequence === 'number' &&
      Number.isInteger(quotation.submissionSequence) &&
      quotation.submissionSequence >= 1
    ) {
      if (seenSubmissionSequences.has(quotation.submissionSequence)) {
        excludedSubmissions.push({
          quotationId: quotation.id,
          quotationReference: quotation.quotationReference,
          submissionReference: quotation.submissionReference,
          reason: 'Rejected: duplicate accepted submission sequence',
        })
        continue
      }
      seenSubmissionSequences.add(quotation.submissionSequence)
    }

    seenQuotationIds.add(quotation.id)
    seenSupplierIds.add(quotation.supplierId)
    validSubmissions.push(quotation)
  }

  const submissionClosed = !isPreDeadlineLocked && tender.status !== 'Draft'
  const documentsReviewed =
    validSubmissions.length > 0 &&
    validSubmissions.every((q) => {
      const analysis = analysisRecords.find((a) => a.quotationId === q.id)
      return analysis?.status === 'Review Completed'
    })

  const integrityChecksCompleted =
    validSubmissions.length > 0 &&
    validSubmissions.every((q) => {
      const integ = integrityRecords.find((i) => i.quotationId === q.id)
      return integ && integ.integrityStatus !== 'Unchecked'
    })

  const eligibilityVerificationsCompleted =
    validSubmissions.length > 0 &&
    validSubmissions.every((q) => {
      const reqs = verificationRequirements.filter(
        (v) => v.quotationId === q.id,
      )
      return (
        reqs.length > 0 &&
        reqs.every(
          (r) =>
            r.status === 'Verified' ||
            r.status === 'Failed' ||
            r.status === 'Expired',
        )
      )
    })

  const requestedQty = tender.items[0]?.quantity ?? 0
  const minWarranty = tender.eligibilityRequirements.minimumWarrantyYears
  const maxDelivery = tender.eligibilityRequirements.maxDeliveryDays

  const rawRows: SupplierEvaluationRow[] = validSubmissions.map((quotation) => {
    const analysis = analysisRecords.find((a) => a.quotationId === quotation.id)
    const verReqs = verificationRequirements.filter(
      (v) => v.quotationId === quotation.id,
    )
    const integrity = integrityRecords.find(
      (i) => i.quotationId === quotation.id,
    )

    const quotedAmountLkr = getEffectiveNumeric(
      analysis,
      'totalPrice',
      quotation.pricing.totalAmount,
    )
    const offeredQty = getEffectiveNumeric(
      analysis,
      'quantity',
      quotation.items[0]?.quantity ?? 0,
    )
    const offeredWarranty = getEffectiveNumeric(
      analysis,
      'warrantyPeriod',
      quotation.eligibilityDeclarations.offeredWarrantyYears,
    )
    const offeredDelivery = getEffectiveNumeric(
      analysis,
      'deliveryDuration',
      quotation.deliveryTerms.deliveryDays,
    )

    const quantityCompliance: ComplianceCheckOutcome =
      offeredQty === requestedQty ? 'Passed' : 'Failed'
    const budgetCompliance: ComplianceCheckOutcome =
      quotedAmountLkr <= tender.maxBudget ? 'Passed' : 'Failed'
    const warrantyCompliance: ComplianceCheckOutcome =
      offeredWarranty >= minWarranty ? 'Passed' : 'Failed'
    const deliveryCompliance: ComplianceCheckOutcome =
      offeredDelivery <= maxDelivery ? 'Passed' : 'Failed'

    const techMatchFailed = analysis?.requirementMatches.some(
      (m) =>
        m.id === 'req-technical-specs' &&
        m.status === 'Does Not Meet Requirement',
    )
    const technicalCompliance: ComplianceCheckOutcome = !analysis ||
      analysis.status === 'Not Analyzed' ||
      analysis.status === 'Queued' ||
      analysis.status === 'Processing' ||
      analysis.status === 'Failed'
      ? 'Pending'
      : techMatchFailed
        ? 'Failed'
        : analysis.status === 'Review Completed'
          ? 'Passed'
          : 'Pending'

    const verSummary = evaluateAggregateVerificationStatus(verReqs)
    const eligibilityVerificationStatus = verSummary.outcome

    const quotationIntegrityStatus: ComplianceCheckOutcome = !integrity ||
      integrity.integrityStatus === 'Unchecked'
      ? 'Pending'
      : integrity.integrityStatus === 'Tampering Detected (Local Mismatch)'
        ? 'Failed'
        : 'Passed'

    const deadlineMs = Date.parse(tender.submissionDeadline)
    const validUntilMs = quotation.validUntil
      ? Date.parse(quotation.validUntil)
      : Number.NaN
    const validityCompliance: ComplianceCheckOutcome =
      !Number.isNaN(deadlineMs) && !Number.isNaN(validUntilMs) && validUntilMs < deadlineMs
        ? 'Failed'
        : 'Passed'

    const detailsBreakdown: CriterionEvaluationDetail[] = [
      {
        criterion: 'Requested Quantity',
        required: `${requestedQty} ${tender.items[0]?.unit ?? 'Units'}`,
        offered: `${offeredQty} ${tender.items[0]?.unit ?? 'Units'}`,
        outcome: quantityCompliance,
        note:
          quantityCompliance === 'Passed'
            ? 'Exact requested quantity satisfied.'
            : `Quantity mismatch (requires ${requestedQty}).`,
      },
      {
        criterion: 'Maximum Budget Ceiling',
        required: `≤ ${formatLkr(tender.maxBudget)}`,
        offered: formatLkr(quotedAmountLkr),
        outcome: budgetCompliance,
        note:
          budgetCompliance === 'Passed'
            ? 'Total price is within maximum budget.'
            : 'Quoted price exceeds tender budget ceiling.',
      },
      {
        criterion: 'Minimum Warranty',
        required: `≥ ${minWarranty} ${minWarranty === 1 ? 'year' : 'years'}`,
        offered: `${offeredWarranty} ${offeredWarranty === 1 ? 'year' : 'years'}`,
        outcome: warrantyCompliance,
        note:
          warrantyCompliance === 'Passed'
            ? 'Meets minimum warranty duration.'
            : `Warranty below ${minWarranty}-year minimum requirement.`,
      },
      {
        criterion: 'Maximum Delivery Duration',
        required: `≤ ${maxDelivery} days`,
        offered: `${offeredDelivery} days`,
        outcome: deliveryCompliance,
        note:
          deliveryCompliance === 'Passed'
            ? 'Within maximum delivery window.'
            : `Delivery duration exceeds ${maxDelivery}-day limit.`,
      },
      {
        criterion: 'Document Review & Technical Specs',
        required: 'Human review completed & specs compliant',
        offered: analysis?.status ?? 'Not Analyzed',
        outcome: technicalCompliance,
        note:
          technicalCompliance === 'Passed'
            ? 'Document review completed and technical specs confirmed.'
            : technicalCompliance === 'Failed'
              ? 'Technical specifications failed compliance check.'
              : 'Document AI analysis & human review must be marked Review Completed.',
      },
      {
        criterion: 'Eligibility Verification (Midnight / Demo)',
        required: 'All mandatory eligibility requirements verified',
        offered: verSummary.summaryLabel,
        outcome: eligibilityVerificationStatus,
        note:
          eligibilityVerificationStatus === 'Passed'
            ? 'Synthetic/Midnight eligibility requirements satisfied.'
            : eligibilityVerificationStatus === 'Failed'
              ? verSummary.failureReasons.join('; ')
              : 'Mandatory eligibility verification is pending or incomplete.',
      },
      {
        criterion: 'Quotation Integrity Check',
        required: 'No tampering / hash mismatch',
        offered: integrity?.integrityStatus ?? 'Unchecked',
        outcome: quotationIntegrityStatus,
        note:
          quotationIntegrityStatus === 'Passed'
            ? 'Local snapshot fingerprint matches original submission.'
            : quotationIntegrityStatus === 'Failed'
              ? 'Tampering detected: modified copy differs from original quotation.'
              : 'Integrity check pending.',
      },
      ...(validityCompliance === 'Failed'
        ? [
            {
              criterion: 'Validity at Submission Deadline',
              required: `Valid until >= ${tender.submissionDeadline}`,
              offered: quotation.validUntil ?? 'Not specified',
              outcome: 'Failed' as const,
              note: 'Quotation validity expired before the tender submission deadline.',
            },
          ]
        : []),
    ]

    const reasons = detailsBreakdown
      .filter((d) => d.outcome === 'Failed' || d.outcome === 'Pending')
      .map((d) => `${d.criterion}: ${d.note}`)

    const hasAnyFailure = detailsBreakdown.some((d) => d.outcome === 'Failed')
    const hasAnyPending = detailsBreakdown.some((d) => d.outcome === 'Pending')

    const finalStatus: SupplierEvaluationRow['finalStatus'] = hasAnyFailure
      ? 'Disqualified'
      : hasAnyPending
        ? 'Pending Review'
        : 'Qualified'

    return {
      quotationId: quotation.id,
      submissionReference: quotation.submissionReference,
      quotationReference: quotation.quotationReference,
      supplierId: quotation.supplierId,
      supplierName: quotation.supplierInfo.organizationName,
      quotedAmountLkr,
      quantityCompliance,
      warrantyCompliance,
      deliveryCompliance,
      technicalCompliance,
      eligibilityVerificationStatus,
      quotationIntegrityStatus,
      finalStatus,
      submissionSequence: quotation.submissionSequence ?? null,
      reasons,
      detailsBreakdown,
    }
  })

  // Rank ONLY Qualified suppliers by ascending quotedAmountLkr;
  // break price ties by earliest accepted submission_sequence when available.
  const hasValidSequence = (value: number | null | undefined): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 1

  const qualifiedSorted = rawRows
    .filter((r) => r.finalStatus === 'Qualified')
    .sort((a, b) => {
      if (a.quotedAmountLkr !== b.quotedAmountLkr) {
        return a.quotedAmountLkr - b.quotedAmountLkr
      }
      if (
        hasValidSequence(a.submissionSequence) &&
        hasValidSequence(b.submissionSequence)
      ) {
        return a.submissionSequence - b.submissionSequence
      }
      return 0
    })

  const rankById = new Map<string, number>()
  qualifiedSorted.forEach((row, index) => {
    rankById.set(row.quotationId, index + 1)
  })

  const topTwoTiedOnPrice =
    qualifiedSorted.length >= 2 &&
    qualifiedSorted[0].quotedAmountLkr === qualifiedSorted[1].quotedAmountLkr
  const canBreakTopTieBySequence =
    topTwoTiedOnPrice &&
    hasValidSequence(qualifiedSorted[0].submissionSequence) &&
    hasValidSequence(qualifiedSorted[1].submissionSequence) &&
    qualifiedSorted[0].submissionSequence !== qualifiedSorted[1].submissionSequence

  const hasTieRequiringResolution =
    topTwoTiedOnPrice && !canBreakTopTieBySequence
  const tieResolutionNote = canBreakTopTieBySequence
    ? `Equal lowest total price (${formatLkr(qualifiedSorted[0].quotedAmountLkr)}) resolved using earliest accepted submission_sequence (#${qualifiedSorted[0].submissionSequence}).`
    : null

  const rows: SupplierEvaluationRow[] = rawRows
    .map((row) => ({
      ...row,
      rank: rankById.get(row.quotationId),
      tieBreakApplied:
        canBreakTopTieBySequence && row.quotationId === qualifiedSorted[0].quotationId,
    }))
    .sort((a, b) => {
      if (a.rank && b.rank) return a.rank - b.rank
      if (a.rank) return -1
      if (b.rank) return 1
      if (a.finalStatus === 'Pending Review' && b.finalStatus === 'Disqualified')
        return -1
      if (a.finalStatus === 'Disqualified' && b.finalStatus === 'Pending Review')
        return 1
      return a.quotedAmountLkr - b.quotedAmountLkr
    })

  const recommended =
    !hasTieRequiringResolution && qualifiedSorted.length > 0
      ? qualifiedSorted[0]
      : undefined

  const commercialConditionsEvaluated =
    validSubmissions.length > 0 &&
    rows.every(
      (r) =>
        r.quantityCompliance !== 'Pending' &&
        r.warrantyCompliance !== 'Pending' &&
        r.deliveryCompliance !== 'Pending',
    )

  const readiness: EvaluationReadinessChecklist = {
    submissionClosed,
    documentsReviewed,
    commercialConditionsEvaluated,
    eligibilityVerificationsCompleted,
    integrityChecksCompleted,
    allValidSubmissionsIncluded: validSubmissions.length > 0,
  }

  const isReadyToAward =
    readiness.submissionClosed &&
    readiness.documentsReviewed &&
    readiness.commercialConditionsEvaluated &&
    readiness.eligibilityVerificationsCompleted &&
    readiness.integrityChecksCompleted &&
    readiness.allValidSubmissionsIncluded &&
    !hasTieRequiringResolution &&
    Boolean(recommended)

  const noEligibleBids =
    !isPreDeadlineLocked &&
    validSubmissions.length > 0 &&
    qualifiedSorted.length === 0

  const backendEquivalentStatus: BackendEvaluationStatus = isPreDeadlineLocked
    ? 'NOT_STARTED'
    : validSubmissions.length === 0
      ? 'NO_BIDS'
      : noEligibleBids
        ? 'NO_ELIGIBLE_BID'
        : isReadyToAward ||
            tender.status === 'Awarded' ||
            tender.status === 'Completed'
          ? 'COMPLETED'
          : 'PENDING'

  return {
    tenderId: tender.id,
    evaluationId: null,
    status: backendEquivalentStatus,
    frozenBidSet: tender.frozenBidSet ?? null,
    winnerSupplierOrganizationId: recommended?.supplierId ?? null,
    tenderReference: tender.reference,
    tenderTitle: tender.title,
    evaluationMethod: tender.evaluationCriteria.primaryMethod,
    algorithmVersion: 'draft-1',
    ruleCommitmentLabel: tender.evaluationCriteria.rulesLockedInDemo
      ? 'Published rules locked in demo workflow (Simulated rule lock)'
      : 'Draft rules',
    isSimulated: true,
    midnightVerificationStatus: 'Not Verified (Pending Midnight)',
    isPreDeadlineLocked,
    readiness,
    isReadyToAward,
    noEligibleBids,
    tieResolutionNote,
    totalSubmissionsCount: validSubmissions.length + excludedSubmissions.length,
    consideredCount: validSubmissions.length,
    excludedSubmissions,
    rows,
    hasTieRequiringResolution,
    recommendedQuotationId: recommended?.quotationId,
    recommendedSupplierName: recommended?.supplierName,
    recommendedAmountLkr: recommended?.quotedAmountLkr,
    evaluatedAt: new Date().toISOString(),
    reviewerIdentity,
    isAwarded: tender.status === 'Awarded' || tender.status === 'Completed',
    auditTrail,
  }
}
