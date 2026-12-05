import type { ComplianceCheckOutcome } from '../types/evaluation'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import type {
  VerificationRequirementRecord,
  VerificationStatus,
} from '../types/verification'

export function buildVerificationRequirementsForQuotation(
  quotation: QuotationRecord,
  tender: Tender,
  defaultStatus: VerificationStatus = 'Not Requested',
  isDemoVerifiedPreset = false,
): VerificationRequirementRecord[] {
  const now = quotation.updatedAt || quotation.createdAt
  const req = tender.eligibilityRequirements
  const proofSourceLabel = isDemoVerifiedPreset
    ? 'Synthetic Verification Seed (Demo Only — Not Live Midnight Proof)'
    : 'Not Yet Verified via Midnight'

  const base = {
    quotationId: quotation.id,
    quotationReference: quotation.quotationReference,
    submissionReference: quotation.submissionReference,
    tenderId: tender.id,
    tenderReference: tender.reference,
    tenderTitle: tender.title,
    supplierId: quotation.supplierId,
    proofSourceLabel,
    isSimulatedDemo: true,
    updatedAt: now,
  }

  const records: VerificationRequirementRecord[] = [
    {
      ...base,
      id: `ver-${quotation.id}-reg`,
      requirementKey: 'business_registration',
      requirementName: 'Business Registration',
      requiredCondition: req.verifiedBusinessRegistration
        ? 'Active verified business registration required'
        : 'Business registration declaration',
      credentialSourceType: 'Authenticated Credential',
      evidenceType: 'Registrar of Companies Credential',
      privateAttributeDescription:
        'Full corporate registration certificate and owner details',
      publicConditionDescription:
        'Supplier holds a valid, active corporate registration',
      status: defaultStatus,
      issuerName: isDemoVerifiedPreset
        ? 'Synthetic Registrar Issuer (Demo)'
        : undefined,
    },
    {
      ...base,
      id: `ver-${quotation.id}-exp`,
      requirementKey: 'years_experience',
      requirementName: 'Minimum Years of Experience',
      requiredCondition: `At least ${req.minimumYearsExperience} years operating history`,
      credentialSourceType: 'Self-Declared Information',
      evidenceType: 'Operating History Attestation',
      privateAttributeDescription: 'Incorporation date and client contract ledger',
      publicConditionDescription: `Operating experience ≥ ${req.minimumYearsExperience} years`,
      status:
        defaultStatus === 'Verified' ? 'Verified' : 'Not Requested',
      issuerName: isDemoVerifiedPreset
        ? 'Synthetic Registry Attestation (Demo)'
        : undefined,
    },
    {
      ...base,
      id: `ver-${quotation.id}-cert`,
      requirementKey: 'required_certifications',
      requirementName: 'Required Certifications',
      requiredCondition:
        req.requiredCertifications.join(', ') || 'Applicable trade certifications',
      credentialSourceType: 'Authenticated Credential',
      evidenceType: 'Accredited Certification Credential',
      privateAttributeDescription:
        'Certificate numbers, partner tier details and audit reports',
      publicConditionDescription:
        'Supplier holds valid required certifications for this tender',
      status:
        defaultStatus === 'Verified'
          ? 'Verified'
          : quotation.eligibilityDeclarations.certificationsDeclared
            ? 'Pending'
            : 'Credential Required',
      issuerName: isDemoVerifiedPreset
        ? 'Synthetic Accreditation Issuer (Demo)'
        : undefined,
    },
    {
      ...base,
      id: `ver-${quotation.id}-fin`,
      requirementKey: 'financial_eligibility',
      requirementName: 'Financial Eligibility',
      requiredCondition:
        req.financialEligibilityNote ||
        'Standard financial standing declaration',
      credentialSourceType: 'Authenticated Credential',
      evidenceType: 'Financial Standing Proof',
      privateAttributeDescription:
        'Authenticated annual business revenue and balance sheet figures',
      publicConditionDescription:
        'Annual business revenue meets the tender minimum requirement',
      status: req.financialEligibilityNote
        ? defaultStatus === 'Verified'
          ? 'Verified'
          : 'Credential Required'
        : 'Verified',
      issuerName: isDemoVerifiedPreset
        ? 'Synthetic Financial Attestor (Demo)'
        : undefined,
    },
    {
      ...base,
      id: `ver-${quotation.id}-war`,
      requirementKey: 'warranty_requirement',
      requirementName: 'Warranty Requirements',
      requiredCondition: `Minimum ${req.minimumWarrantyYears} years warranty coverage`,
      credentialSourceType: 'Commercial Offer Requirement',
      evidenceType: 'Commercial Warranty Undertaking',
      privateAttributeDescription:
        'Supplier OEM support pricing and service SLA structure',
      publicConditionDescription: `Quoted warranty ≥ ${req.minimumWarrantyYears} years`,
      status: defaultStatus === 'Verified' ? 'Verified' : 'Pending',
    },
    {
      ...base,
      id: `ver-${quotation.id}-del`,
      requirementKey: 'delivery_capability',
      requirementName: 'Delivery Capability',
      requiredCondition: `Maximum ${req.maxDeliveryDays} days delivery window`,
      credentialSourceType: 'Commercial Offer Requirement',
      evidenceType: 'Logistics & Fulfillment Schedule',
      privateAttributeDescription:
        'Warehouse stock levels and supplier logistics routing',
      publicConditionDescription: `Proposed delivery ≤ ${req.maxDeliveryDays} days`,
      status: defaultStatus === 'Verified' ? 'Verified' : 'Pending',
    },
  ]

  return records
}

export function evaluateAggregateVerificationStatus(
  records: VerificationRequirementRecord[],
): {
  outcome: ComplianceCheckOutcome
  summaryLabel: string
  failureReasons: string[]
} {
  if (records.length === 0) {
    return {
      outcome: 'Pending',
      summaryLabel: 'No verification records initialized',
      failureReasons: [],
    }
  }

  const failed = records.filter(
    (r) => r.status === 'Failed' || r.status === 'Expired',
  )
  if (failed.length > 0) {
    return {
      outcome: 'Failed',
      summaryLabel: `${failed.length} requirement(s) failed or expired`,
      failureReasons: failed.map(
        (f) =>
          `${f.requirementName}: ${f.status}${f.failureOrReviewReason ? ` (${f.failureOrReviewReason})` : ''}`,
      ),
    }
  }

  const allVerified = records.every((r) => r.status === 'Verified')
  if (allVerified) {
    return {
      outcome: 'Passed',
      summaryLabel: 'All required demo verifications satisfied',
      failureReasons: [],
    }
  }

  const pendingCount = records.filter((r) => r.status !== 'Verified').length
  return {
    outcome: 'Pending',
    summaryLabel: `${pendingCount} requirement(s) pending or unverified`,
    failureReasons: [],
  }
}
