import { INITIAL_MOCK_QUOTATIONS } from './mockQuotations'
import { INITIAL_MOCK_TENDERS } from './mockTenders'
import type {
  DocumentAnalysisRecord,
  DocumentAnalysisStatus,
  ExtractedFieldRecord,
} from '../types/analysis'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import {
  detectAnalysisFindings,
  matchTenderRequirements,
} from '../utils/requirementMatcher'

export function buildExtractedFieldsFromQuotation(
  quotation: QuotationRecord,
  options?: {
    includeConfidence?: boolean
    includeSourceRefs?: boolean
    omitValidityDate?: boolean
  },
): ExtractedFieldRecord[] {
  const firstItem = quotation.items[0]
  const ref = options?.includeSourceRefs
    ? `${quotation.documents[0]?.fileName ?? 'Quotation_Package.pdf'} · Page 1`
    : undefined
  const confidence = options?.includeConfidence ? 0.92 : undefined

  const fields: ExtractedFieldRecord[] = [
    {
      key: 'supplierOrganizationName',
      label: 'Supplier Organization Name',
      expectedDataType: 'string',
      originalExtractedValue: quotation.supplierInfo.organizationName,
      reviewedValue: null,
      sourceDocumentReference: ref,
      confidenceScore: confidence,
      reviewStatus: 'Unreviewed',
    },
    {
      key: 'quotationReference',
      label: 'Quotation Reference',
      expectedDataType: 'string',
      originalExtractedValue: quotation.quotationReference,
      reviewedValue: null,
      sourceDocumentReference: ref,
      confidenceScore: options?.includeConfidence ? 0.97 : undefined,
      reviewStatus: 'Unreviewed',
    },
    {
      key: 'productName',
      label: 'Product Name',
      expectedDataType: 'string',
      originalExtractedValue: firstItem?.offeredProduct ?? '',
      reviewedValue: null,
      sourceDocumentReference: ref,
      confidenceScore: confidence,
      reviewStatus: 'Unreviewed',
    },
    {
      key: 'brandAndModel',
      label: 'Brand & Model',
      expectedDataType: 'string',
      originalExtractedValue: firstItem
        ? `${firstItem.brand} ${firstItem.model}`.trim()
        : '',
      reviewedValue: null,
      sourceDocumentReference: ref,
      confidenceScore: options?.includeConfidence ? 0.89 : undefined,
      reviewStatus: 'Unreviewed',
    },
    {
      key: 'quantity',
      label: 'Quantity',
      expectedDataType: 'number',
      originalExtractedValue: firstItem?.quantity ?? null,
      reviewedValue: null,
      sourceDocumentReference: ref,
      confidenceScore: options?.includeConfidence ? 0.96 : undefined,
      reviewStatus: 'Unreviewed',
    },
    {
      key: 'unitPrice',
      label: 'Unit Price (LKR)',
      expectedDataType: 'currency_lkr',
      originalExtractedValue: firstItem?.unitPrice ?? null,
      reviewedValue: null,
      sourceDocumentReference: ref,
      confidenceScore: options?.includeConfidence ? 0.93 : undefined,
      reviewStatus: 'Unreviewed',
    },
    {
      key: 'totalPrice',
      label: 'Total Price (LKR)',
      expectedDataType: 'currency_lkr',
      originalExtractedValue: quotation.pricing.totalAmount,
      reviewedValue: null,
      sourceDocumentReference: ref,
      confidenceScore: options?.includeConfidence ? 0.95 : undefined,
      reviewStatus: 'Unreviewed',
    },
    {
      key: 'warrantyPeriod',
      label: 'Warranty Period (Years)',
      expectedDataType: 'duration_years',
      originalExtractedValue:
        quotation.eligibilityDeclarations.offeredWarrantyYears,
      reviewedValue: null,
      sourceDocumentReference: options?.includeSourceRefs
        ? `${quotation.documents[1]?.fileName ?? quotation.documents[0]?.fileName ?? 'Quotation_Package.pdf'} · Terms`
        : undefined,
      confidenceScore: options?.includeConfidence ? 0.84 : undefined,
      reviewStatus: 'Unreviewed',
    },
    {
      key: 'deliveryDuration',
      label: 'Delivery Duration (Days)',
      expectedDataType: 'duration_days',
      originalExtractedValue: quotation.deliveryTerms.deliveryDays,
      reviewedValue: null,
      sourceDocumentReference: ref,
      confidenceScore: options?.includeConfidence ? 0.88 : undefined,
      reviewStatus: 'Unreviewed',
    },
    {
      key: 'paymentTerms',
      label: 'Payment Terms',
      expectedDataType: 'string',
      originalExtractedValue: quotation.deliveryTerms.paymentTerms,
      reviewedValue: null,
      sourceDocumentReference: ref,
      reviewStatus: 'Unreviewed',
    },
    {
      key: 'quotationValidityDate',
      label: 'Quotation Validity (Date)',
      expectedDataType: 'date',
      originalExtractedValue: options?.omitValidityDate
        ? null
        : quotation.deliveryTerms.proposedDeliveryDate,
      reviewedValue: null,
      reviewStatus: 'Unreviewed',
    },
    {
      key: 'requiredCertifications',
      label: 'Required Certifications',
      expectedDataType: 'string_list',
      originalExtractedValue:
        quotation.eligibilityDeclarations.certificationsDeclared || null,
      reviewedValue: null,
      reviewStatus: 'Unreviewed',
    },
    {
      key: 'businessRegistration',
      label: 'Business Registration Number',
      expectedDataType: 'string',
      originalExtractedValue: quotation.supplierInfo.registrationNumber,
      reviewedValue: null,
      sourceDocumentReference: ref,
      reviewStatus: 'Unreviewed',
    },
  ]

  return fields
}

export function createAnalysisRecordForQuotation(
  quotation: QuotationRecord,
  tender: Tender,
  status: DocumentAnalysisStatus,
  overrides?: {
    errorMessage?: string
    omitValidityDate?: boolean
    includeConfidence?: boolean
    includeSourceRefs?: boolean
  },
): DocumentAnalysisRecord {
  const isCompletedOrReview =
    status === 'Review Required' || status === 'Review Completed'
  const fields = isCompletedOrReview
    ? buildExtractedFieldsFromQuotation(quotation, {
        includeConfidence: overrides?.includeConfidence ?? true,
        includeSourceRefs:
          overrides?.includeSourceRefs ?? quotation.documents.length > 0,
        omitValidityDate: overrides?.omitValidityDate,
      })
    : []

  const reviewedFields =
    status === 'Review Completed'
      ? fields.map((f) => ({
          ...f,
          reviewStatus: 'Confirmed' as const,
        }))
      : fields

  const matches = isCompletedOrReview
    ? matchTenderRequirements(tender, reviewedFields, quotation)
    : []
  const findings = isCompletedOrReview
    ? detectAnalysisFindings(tender, reviewedFields, matches, quotation)
    : []

  const primaryDoc = quotation.documents[0]

  return {
    id: `analysis-${quotation.id}`,
    quotationId: quotation.id,
    quotationReference: quotation.quotationReference,
    submissionReference: quotation.submissionReference,
    tenderId: quotation.tenderId,
    tenderReference: quotation.tenderReference,
    tenderTitle: quotation.tenderTitle,
    documentName:
      primaryDoc?.fileName ?? `${quotation.quotationReference}_Summary.pdf`,
    documentType: primaryDoc?.category ?? 'Quotation PDF',
    fileSizeBytes: primaryDoc?.fileSizeBytes ?? 348000,
    pageCount: primaryDoc ? 4 : 1,
    hasOriginalLocalFile: false,
    isSimulatedDemo: true,
    status,
    errorMessage: overrides?.errorMessage,
    processingStages: {
      documentSelected: true,
      documentProcessing: status !== 'Not Analyzed' && status !== 'Queued',
      textExtraction: isCompletedOrReview,
      structuredInfoExtraction: isCompletedOrReview,
      requirementComparison: isCompletedOrReview,
      humanReviewRequired:
        status === 'Review Required' || status === 'Review Completed',
      reviewCompleted: status === 'Review Completed',
    },
    extractedFields: reviewedFields,
    requirementMatches: matches,
    findings,
    reviewerNotes:
      status === 'Review Completed'
        ? 'All extracted fields verified in demonstration review.'
        : '',
    reviewCompletedAt:
      status === 'Review Completed' ? quotation.updatedAt : undefined,
    reviewedBy:
      status === 'Review Completed' ? 'Nadia Perera (Demo Reviewer)' : undefined,
    updatedAt: quotation.updatedAt || quotation.createdAt,
  }
}

function buildInitialAnalysisSeed(): DocumentAnalysisRecord[] {
  const statusByQuotationId: Record<
    string,
    {
      status: DocumentAnalysisStatus
      omitValidityDate?: boolean
      errorMessage?: string
    }
  > = {
    'quot-001-1': { status: 'Review Required' },
    'quot-001-2': { status: 'Review Completed' },
    'quot-001-3': { status: 'Review Required', omitValidityDate: true },
    'quot-001-4': { status: 'Not Analyzed' },
    'quot-001-5': { status: 'Review Required' },
    'quot-002-1': { status: 'Review Required' },
    'quot-003-1': { status: 'Review Completed' },
    'quot-004-1': { status: 'Review Completed' },
  }

  return INITIAL_MOCK_QUOTATIONS.filter((q) => q.status !== 'Draft')
    .map((quotation) => {
      const tender = INITIAL_MOCK_TENDERS.find(
        (t) => t.id === quotation.tenderId,
      )
      if (!tender) return null
      const preset = statusByQuotationId[quotation.id] ?? {
        status: 'Not Analyzed' as DocumentAnalysisStatus,
      }
      return createAnalysisRecordForQuotation(quotation, tender, preset.status, {
        omitValidityDate: preset.omitValidityDate,
        errorMessage: preset.errorMessage,
      })
    })
    .filter((item): item is DocumentAnalysisRecord => item !== null)
}

export const INITIAL_MOCK_ANALYSIS_RESULTS: DocumentAnalysisRecord[] =
  buildInitialAnalysisSeed()
