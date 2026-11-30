import type {
  DocumentAnalysisRecord,
  DocumentFinding,
  ExtractedFieldRecord,
  RequirementMatchResult,
} from '../types/analysis'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import { formatLkr } from './tenderFormatters'

function getNumericFieldValue(
  fields: ExtractedFieldRecord[],
  key: ExtractedFieldRecord['key'],
): number | null {
  const field = fields.find((f) => f.key === key)
  if (!field) return null
  const activeValue = field.reviewedValue ?? field.originalExtractedValue
  if (activeValue === null || activeValue === '') return null
  const parsed = Number(activeValue)
  return Number.isFinite(parsed) ? parsed : null
}

function getStringFieldValue(
  fields: ExtractedFieldRecord[],
  key: ExtractedFieldRecord['key'],
): string {
  const field = fields.find((f) => f.key === key)
  if (!field) return ''
  const activeValue = field.reviewedValue ?? field.originalExtractedValue
  return activeValue === null ? '' : String(activeValue).trim()
}

/**
 * Deterministically evaluates numerical and structured tender requirements against
 * reviewed/extracted quotation fields. AI scores never override mandatory tender rules.
 */
export function matchTenderRequirements(
  tender: Tender,
  fields: ExtractedFieldRecord[],
  quotation?: QuotationRecord | null,
): RequirementMatchResult[] {
  const requestedItem = tender.items[0]
  const requiredQuantity = requestedItem?.quantity ?? 0
  const offeredQuantity =
    getNumericFieldValue(fields, 'quantity') ??
    quotation?.items[0]?.quantity ??
    null

  const totalPrice =
    getNumericFieldValue(fields, 'totalPrice') ??
    quotation?.pricing.totalAmount ??
    null

  const warrantyYears =
    getNumericFieldValue(fields, 'warrantyPeriod') ??
    quotation?.eligibilityDeclarations.offeredWarrantyYears ??
    null

  const deliveryDays =
    getNumericFieldValue(fields, 'deliveryDuration') ??
    quotation?.deliveryTerms.deliveryDays ??
    null

  const specsOffered = getStringFieldValue(fields, 'brandAndModel')
  const certifications = getStringFieldValue(fields, 'requiredCertifications')
  const businessReg = getStringFieldValue(fields, 'businessRegistration')

  const results: RequirementMatchResult[] = [
    {
      id: 'req-quantity',
      requirementName: 'Requested Quantity',
      requiredValue: `${requiredQuantity} ${requestedItem?.unit ?? 'Units'}`,
      offeredValue:
        offeredQuantity === null
          ? 'Missing'
          : `${offeredQuantity} ${requestedItem?.unit ?? 'Units'}`,
      status:
        offeredQuantity === null
          ? 'Missing Information'
          : offeredQuantity === requiredQuantity
            ? 'Meets Requirement'
            : 'Does Not Meet Requirement',
      evidenceAvailable: offeredQuantity !== null,
      evidenceReference: fields.find((f) => f.key === 'quantity')
        ?.sourceDocumentReference,
      reviewNotes:
        offeredQuantity === null
          ? 'Quantity could not be confirmed from extracted fields.'
          : offeredQuantity === requiredQuantity
            ? 'Exact requested quantity satisfied.'
            : `Quantity mismatch: tender requires ${requiredQuantity}.`,
    },
    {
      id: 'req-budget',
      requirementName: 'Maximum Budget Ceiling',
      requiredValue: `≤ ${formatLkr(tender.maxBudget)}`,
      offeredValue: totalPrice === null ? 'Missing' : formatLkr(totalPrice),
      status:
        totalPrice === null
          ? 'Missing Information'
          : totalPrice <= tender.maxBudget
            ? 'Meets Requirement'
            : 'Does Not Meet Requirement',
      evidenceAvailable: totalPrice !== null,
      evidenceReference: fields.find((f) => f.key === 'totalPrice')
        ?.sourceDocumentReference,
      reviewNotes:
        totalPrice === null
          ? 'Total price missing; manual extraction review needed.'
          : totalPrice <= tender.maxBudget
            ? 'Quoted total is within buyer budget ceiling.'
            : 'Quoted total exceeds maximum budget.',
    },
    {
      id: 'req-warranty',
      requirementName: 'Minimum Warranty Duration',
      requiredValue: `At least ${tender.eligibilityRequirements.minimumWarrantyYears} years`,
      offeredValue:
        warrantyYears === null
          ? 'Missing'
          : `${warrantyYears} ${warrantyYears === 1 ? 'year' : 'years'}`,
      status:
        warrantyYears === null
          ? 'Missing Information'
          : warrantyYears >= tender.eligibilityRequirements.minimumWarrantyYears
            ? 'Meets Requirement'
            : 'Does Not Meet Requirement',
      evidenceAvailable: warrantyYears !== null,
      evidenceReference: fields.find((f) => f.key === 'warrantyPeriod')
        ?.sourceDocumentReference,
      reviewNotes:
        warrantyYears === null
          ? 'Warranty duration not detected.'
          : warrantyYears >= tender.eligibilityRequirements.minimumWarrantyYears
            ? 'Meets or exceeds minimum warranty rule.'
            : `Below minimum ${tender.eligibilityRequirements.minimumWarrantyYears}-year warranty requirement.`,
    },
    {
      id: 'req-delivery',
      requirementName: 'Maximum Delivery Duration',
      requiredValue: `Maximum ${tender.eligibilityRequirements.maxDeliveryDays} days`,
      offeredValue:
        deliveryDays === null ? 'Missing' : `${deliveryDays} days`,
      status:
        deliveryDays === null
          ? 'Missing Information'
          : deliveryDays <= tender.eligibilityRequirements.maxDeliveryDays
            ? 'Meets Requirement'
            : 'Does Not Meet Requirement',
      evidenceAvailable: deliveryDays !== null,
      evidenceReference: fields.find((f) => f.key === 'deliveryDuration')
        ?.sourceDocumentReference,
      reviewNotes:
        deliveryDays === null
          ? 'Delivery lead time missing.'
          : deliveryDays <= tender.eligibilityRequirements.maxDeliveryDays
            ? 'Within maximum allowed delivery timeline.'
            : `Exceeds maximum ${tender.eligibilityRequirements.maxDeliveryDays}-day delivery requirement.`,
    },
    {
      id: 'req-technical-specs',
      requirementName: 'Technical Specifications Alignment',
      requiredValue: requestedItem?.technicalSpecifications ?? 'Per tender spec',
      offeredValue: specsOffered || 'Pending spec confirmation',
      status: specsOffered ? 'Manual Review Required' : 'Missing Information',
      evidenceAvailable: Boolean(specsOffered),
      evidenceReference: fields.find((f) => f.key === 'brandAndModel')
        ?.sourceDocumentReference,
      reviewNotes:
        'Complex technical specifications require buyer/technical reviewer sign-off.',
    },
    {
      id: 'req-eligibility-credentials',
      requirementName: 'Business Registration & Certifications',
      requiredValue:
        tender.eligibilityRequirements.requiredCertifications.join(', ') ||
        'Verified Business Registration',
      offeredValue:
        [businessReg, certifications].filter(Boolean).join(' · ') ||
        'Missing Declaration',
      status:
        businessReg || certifications
          ? 'Manual Review Required'
          : 'Missing Information',
      evidenceAvailable: Boolean(businessReg || certifications),
      evidenceReference: fields.find((f) => f.key === 'businessRegistration')
        ?.sourceDocumentReference,
      reviewNotes:
        'Awaits Phase 7 Midnight privacy-preserving eligibility verification.',
    },
  ]

  return results
}

/**
 * Generates deterministic review findings from extracted fields and requirement matches.
 * Inconsistencies are flagged for human inspection—never labelled as fraud.
 */
export function detectAnalysisFindings(
  tender: Tender,
  fields: ExtractedFieldRecord[],
  matches: RequirementMatchResult[],
  quotation?: QuotationRecord | null,
  existingFindings: DocumentFinding[] = [],
): DocumentFinding[] {
  const preserveStatus = (
    id: string,
  ): Pick<DocumentFinding, 'resolutionStatus' | 'resolutionNote'> => {
    const prev = existingFindings.find((f) => f.id === id)
    return prev
      ? {
          resolutionStatus: prev.resolutionStatus,
          resolutionNote: prev.resolutionNote,
        }
      : { resolutionStatus: 'Open' }
  }

  const findings: DocumentFinding[] = []

  const warrantyMatch = matches.find((m) => m.id === 'req-warranty')
  if (warrantyMatch?.status === 'Does Not Meet Requirement') {
    const id = 'find-warranty-below-min'
    findings.push({
      id,
      title: 'Warranty below minimum requirement',
      description: `Offered warranty (${warrantyMatch.offeredValue}) is lower than the tender minimum (${warrantyMatch.requiredValue}).`,
      severity: 'Critical',
      affectedField: 'warrantyPeriod',
      evidenceReference: warrantyMatch.evidenceReference,
      recommendedAction:
        'Verify offered warranty document; mark non-compliant during evaluation if not corrected via valid documentation.',
      ...preserveStatus(id),
    })
  }

  const deliveryMatch = matches.find((m) => m.id === 'req-delivery')
  if (deliveryMatch?.status === 'Does Not Meet Requirement') {
    const id = 'find-delivery-exceeds-max'
    findings.push({
      id,
      title: 'Delivery duration exceeds maximum',
      description: `Proposed delivery (${deliveryMatch.offeredValue}) exceeds the buyer limit (${deliveryMatch.requiredValue}).`,
      severity: 'Critical',
      affectedField: 'deliveryDuration',
      evidenceReference: deliveryMatch.evidenceReference,
      recommendedAction:
        'Confirm delivery schedule in quotation PDF before advancing to tender evaluation.',
      ...preserveStatus(id),
    })
  }

  const budgetMatch = matches.find((m) => m.id === 'req-budget')
  if (budgetMatch?.status === 'Does Not Meet Requirement') {
    const id = 'find-over-budget'
    findings.push({
      id,
      title: 'Quotation exceeds maximum budget',
      description: `Quoted total (${budgetMatch.offeredValue}) exceeds the buyer maximum budget (${budgetMatch.requiredValue}).`,
      severity: 'Critical',
      affectedField: 'totalPrice',
      evidenceReference: budgetMatch.evidenceReference,
      recommendedAction:
        'Confirm total pricing and apply tender budget-ceiling rules during evaluation.',
      ...preserveStatus(id),
    })
  }

  const qtyMatch = matches.find((m) => m.id === 'req-quantity')
  if (qtyMatch?.status === 'Does Not Meet Requirement') {
    const id = 'find-quantity-mismatch'
    findings.push({
      id,
      title: 'Quantity mismatch detected',
      description: `Offered quantity (${qtyMatch.offeredValue}) differs from requested quantity (${qtyMatch.requiredValue}).`,
      severity: 'Critical',
      affectedField: 'quantity',
      evidenceReference: qtyMatch.evidenceReference,
      recommendedAction: 'Confirm unit count against requested line items.',
      ...preserveStatus(id),
    })
  }

  const qty = getNumericFieldValue(fields, 'quantity')
  const unitPrice = getNumericFieldValue(fields, 'unitPrice')
  const totalPrice = getNumericFieldValue(fields, 'totalPrice')
  if (
    qty !== null &&
    unitPrice !== null &&
    totalPrice !== null &&
    Math.abs(qty * unitPrice - totalPrice) > 5 &&
    (quotation?.pricing.taxAmount ?? 0) === 0 &&
    (quotation?.pricing.discountAmount ?? 0) === 0
  ) {
    const id = 'find-price-calculation'
    findings.push({
      id,
      title: 'Inconsistent quotation price calculation',
      description: `Quantity × unit price (${formatLkr(qty * unitPrice)}) differs from extracted total (${formatLkr(totalPrice)}).`,
      severity: 'Warning',
      affectedField: 'totalPrice',
      recommendedAction:
        'Verify whether taxes, shipping or discounts account for the difference.',
      ...preserveStatus(id),
    })
  }

  const missingFields = fields.filter(
    (f) => (f.reviewedValue ?? f.originalExtractedValue) === null ||
      String(f.reviewedValue ?? f.originalExtractedValue).trim() === '',
  )
  if (missingFields.length > 0) {
    const id = 'find-missing-fields'
    findings.push({
      id,
      title: 'Missing required extracted fields',
      description: `${missingFields.length} field(s) require manual entry or verification: ${missingFields.map((f) => f.label).join(', ')}.`,
      severity: 'Warning',
      affectedField: missingFields[0].key,
      recommendedAction:
        'Inspect the source quotation document and fill or confirm missing values.',
      ...preserveStatus(id),
    })
  }

  if (quotation && quotation.documents.length === 0) {
    const id = 'find-missing-supporting-docs'
    findings.push({
      id,
      title: 'Missing supporting document attachments',
      description:
        'No supporting quotation or certification PDF metadata is attached to this submission record.',
      severity: 'Warning',
      affectedField: 'requiredCertifications',
      recommendedAction:
        'Flag missing supporting documents for procurement committee review.',
      ...preserveStatus(id),
    })
  }

  if (findings.length === 0) {
    const id = 'find-all-numeric-consistent'
    findings.push({
      id,
      title: 'Numerical requirements and totals consistent',
      description: `Extracted quantity, budget (${formatLkr(tender.maxBudget)}), warranty and delivery parameters align with listed rules. Final compliance remains subject to human review and Midnight verification.`,
      severity: 'Information',
      affectedField: 'quotationReference',
      recommendedAction:
        'Confirm reviewed fields and mark document review complete when ready.',
      ...preserveStatus(id),
    })
  }

  return findings
}

export function countFlaggedInconsistencies(
  record: DocumentAnalysisRecord,
): number {
  return record.findings.filter(
    (f) => f.severity !== 'Information' && f.resolutionStatus === 'Open',
  ).length
}
