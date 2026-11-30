import type { DocumentAnalysisRecord } from '../types/analysis'
import type { ComparisonRow, TenderComparisonResult } from '../types/comparison'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import { matchTenderRequirements } from './requirementMatcher'

function extractNumeric(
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

export function buildTenderComparison(
  tender: Tender,
  quotations: QuotationRecord[],
  analyses: DocumentAnalysisRecord[],
  selectedQuotationIds?: string[],
): TenderComparisonResult {
  const activeQuotations = quotations.filter(
    (q) =>
      q.tenderId === tender.id &&
      q.status !== 'Draft' &&
      q.status !== 'Withdrawn',
  )

  const isPreDeadlineLocked =
    tender.status === 'Open' ||
    activeQuotations.some((q) => q.isSealedPreDeadline)

  if (isPreDeadlineLocked) {
    return {
      tender,
      isPreDeadlineLocked: true,
      rows: [],
    }
  }

  const scopedQuotations =
    selectedQuotationIds && selectedQuotationIds.length > 0
      ? activeQuotations.filter((q) => selectedQuotationIds.includes(q.id))
      : activeQuotations

  const rawRows: ComparisonRow[] = scopedQuotations.map((quotation) => {
    const analysis = analyses.find((a) => a.quotationId === quotation.id)
    const fields = analysis?.extractedFields ?? []

    const matches = matchTenderRequirements(tender, fields, quotation)

    const numericCheckIds = [
      'req-quantity',
      'req-budget',
      'req-warranty',
      'req-delivery',
    ]
    const numericMatches = matches.filter((m) => numericCheckIds.includes(m.id))

    const failedRequirementsCount = matches.filter(
      (m) => m.status === 'Does Not Meet Requirement',
    ).length
    const missingOrManualCount = matches.filter(
      (m) =>
        m.status === 'Missing Information' ||
        m.status === 'Manual Review Required',
    ).length

    const passesNumericalRequirements = numericMatches.every(
      (m) => m.status === 'Meets Requirement',
    )

    const hasMissingNumeric = numericMatches.some(
      (m) => m.status === 'Missing Information',
    )

    const totalPriceLkr = extractNumeric(
      analysis,
      'totalPrice',
      quotation.pricing.totalAmount,
    )
    const warrantyYears = extractNumeric(
      analysis,
      'warrantyPeriod',
      quotation.eligibilityDeclarations.offeredWarrantyYears,
    )
    const deliveryDays = extractNumeric(
      analysis,
      'deliveryDuration',
      quotation.deliveryTerms.deliveryDays,
    )
    const quantityOffered = extractNumeric(
      analysis,
      'quantity',
      quotation.items[0]?.quantity ?? 0,
    )

    const preliminaryEligibilityStatus: ComparisonRow['preliminaryEligibilityStatus'] =
      failedRequirementsCount > 0
        ? 'Fails Listed Requirement(s)'
        : hasMissingNumeric
          ? 'Incomplete / Manual Review'
          : 'Passes Listed Numerical Rules (Pending Midnight ZK)'

    return {
      quotationId: quotation.id,
      submissionReference: quotation.submissionReference,
      quotationReference: quotation.quotationReference,
      supplierName: quotation.supplierInfo.organizationName,
      totalPriceLkr,
      warrantyYears,
      deliveryDays,
      quantityOffered,
      requirementMatches: matches,
      passesNumericalRequirements,
      failedRequirementsCount,
      missingOrManualCount,
      supportingDocumentsCount: quotation.documents.length,
      supportingDocumentsStatus:
        quotation.documents.length > 0
          ? `${quotation.documents.length} file(s) attached`
          : 'No attachments',
      analysisStatus: analysis?.status ?? 'Not Analyzed',
      preliminaryEligibilityStatus,
      isLowestOverallPrice: false,
      isLowestQualifiedPreliminaryPrice: false,
    }
  })

  if (rawRows.length === 0) {
    return {
      tender,
      isPreDeadlineLocked: false,
      rows: [],
    }
  }

  const lowestOverall = [...rawRows].sort(
    (a, b) => a.totalPriceLkr - b.totalPriceLkr,
  )[0]

  const qualifiedCandidates = rawRows
    .filter((row) => row.passesNumericalRequirements)
    .sort((a, b) => a.totalPriceLkr - b.totalPriceLkr)

  const lowestQualified = qualifiedCandidates[0]

  const rows = rawRows
    .map((row) => ({
      ...row,
      isLowestOverallPrice: row.quotationId === lowestOverall?.quotationId,
      isLowestQualifiedPreliminaryPrice:
        Boolean(lowestQualified) &&
        row.quotationId === lowestQualified?.quotationId,
    }))
    .sort((a, b) => a.totalPriceLkr - b.totalPriceLkr)

  return {
    tender,
    isPreDeadlineLocked: false,
    rows,
    lowestOverallQuotationId: lowestOverall?.quotationId,
    lowestQualifiedPreliminaryQuotationId: lowestQualified?.quotationId,
  }
}

export function exportComparisonCsv(result: TenderComparisonResult): void {
  const headers = [
    'Quotation Ref',
    'Submission Ref',
    'Supplier Organization',
    'Total Price (LKR)',
    'Quantity',
    'Warranty (Years)',
    'Delivery (Days)',
    'AI Analysis Status',
    'Preliminary Numerical Check',
    'Lowest Qualified Preliminary',
  ]

  const lines = result.rows.map((row) => [
    row.quotationReference,
    row.submissionReference,
    `"${row.supplierName.replace(/"/g, '""')}"`,
    String(row.totalPriceLkr),
    String(row.quantityOffered),
    String(row.warrantyYears),
    String(row.deliveryDays),
    row.analysisStatus,
    `"${row.preliminaryEligibilityStatus}"`,
    row.isLowestQualifiedPreliminaryPrice ? 'Yes' : 'No',
  ])

  const csvContent = [headers.join(','), ...lines.map((l) => l.join(','))].join(
    '\n',
  )
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${result.tender.reference}_quotation_comparison_demo.csv`
  anchor.click()
  URL.revokeObjectURL(url)
}
