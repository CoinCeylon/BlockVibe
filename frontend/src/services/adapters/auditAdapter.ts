import { isIntegrationMode } from '../../config/featureFlags'
import type {
  AuditorProcurementRecordSummary,
  ProcurementAuditDetailData,
  SharedAuditEventRecord,
} from '../../types/audit'
import {
  getAuditorEscrowTransactions as getDemoEscrowTransactions,
  getAuditorProcurementSummaries as getDemoSummaries,
  getAuditorVerificationRecords as getDemoVerificationRecords,
  getAuditRecords as getDemoAuditRecords,
  getProcurementAuditDetails as getDemoProcurementAuditDetails,
} from '../auditService'
import { tenderAdapter } from './tenderAdapter'

export const auditAdapter = {
  async getAuditRecords(tenderId?: string): Promise<SharedAuditEventRecord[]> {
    if (isIntegrationMode()) {
      // Dedicated backend audit trail endpoint is not implemented yet in Stage 2.
      return []
    }
    return getDemoAuditRecords(tenderId)
  },

  async getAuditorProcurementSummaries(
    organizationName?: string,
  ): Promise<AuditorProcurementRecordSummary[]> {
    if (!isIntegrationMode()) {
      return getDemoSummaries()
    }

    const tenders = await tenderAdapter.getTenders(organizationName)
    return tenders.map((tender) => ({
      tenderId: tender.id,
      tenderReference: tender.reference,
      tenderTitle: tender.title,
      purchasingOrganization: tender.organizationName,
      category: tender.category,
      selectionMethod: tender.evaluationCriteria.primaryMethod,
      tenderStatus: tender.status,
      submittedQuotationCount: null,
      evaluationStatus: 'Pending',
      awardStatus: 'Not Awarded',
      deliveryStatus: 'Not Started',
      settlementStatus: 'Not Initialized',
      hasFlaggedIssue: false,
      flagSummary: null,
      createdAt: tender.createdAt,
      updatedAt: tender.updatedAt,
    }))
  },

  async getProcurementAuditDetails(
    tenderId: string,
    organizationName?: string,
  ): Promise<ProcurementAuditDetailData | null> {
    if (!isIntegrationMode()) {
      return getDemoProcurementAuditDetails(tenderId)
    }

    const tender = await tenderAdapter.getTenderById(tenderId, organizationName)
    if (!tender) return null

    const summary: AuditorProcurementRecordSummary = {
      tenderId: tender.id,
      tenderReference: tender.reference,
      tenderTitle: tender.title,
      purchasingOrganization: tender.organizationName,
      category: tender.category,
      selectionMethod: tender.evaluationCriteria.primaryMethod,
      tenderStatus: tender.status,
      submittedQuotationCount: null,
      evaluationStatus: 'Pending',
      awardStatus: 'Not Awarded',
      deliveryStatus: 'Not Started',
      settlementStatus: 'Not Initialized',
      hasFlaggedIssue: false,
      flagSummary: null,
      createdAt: tender.createdAt,
      updatedAt: tender.updatedAt,
    }

    return {
      summary,
      publishedRules: {
        maxBudgetLkr: tender.maxBudget,
        submissionDeadline: tender.submissionDeadline,
        expectedDeliveryDate: tender.expectedDeliveryDate || 'Pending schedule',
        deliveryLocation: tender.deliveryLocation,
        evaluationMethod: tender.evaluationCriteria.primaryMethod,
        minWarrantyYears: tender.eligibilityRequirements.minimumWarrantyYears,
        maxDeliveryDays: tender.eligibilityRequirements.maxDeliveryDays,
        requiredCertifications: tender.eligibilityRequirements.requiredCertifications,
      },
      aiReviewCount: 0,
      verifiedChecksCount: 0,
      failedOrPendingChecksCount: 0,
      integrityStatusLabel: 'Pending Backend Verification Integration',
      evaluatedCount: 0,
      excludedSubmissions: [],
      awardDecision: {
        isAwarded: false,
        contractReference: null,
        awardedSupplierName: null,
        awardedAmountLkr: null,
      },
      deliverySummary: {
        deliveryReference: null,
        status: 'Not Started',
        acceptedBy: null,
        acceptedAt: null,
        rejectionReason: null,
        inspectionOutcome: null,
      },
      settlementSummary: {
        escrowReference: null,
        status: 'Not Initialized',
        settlementAmountTada: null,
        network: null,
        latestRef: null,
      },
      auditTimeline: [],
      disclosureNotice:
        'Auditor oversight view is scoped strictly to authorized published tenders returned by GET /tenders/{tender_id}. Quotation, verification, delivery, and settlement records await backend integration.',
    }
  },

  async getAuditorEscrowTransactions() {
    if (isIntegrationMode()) {
      return []
    }
    return getDemoEscrowTransactions()
  },

  async getAuditorVerificationRecords() {
    if (isIntegrationMode()) {
      return []
    }
    return getDemoVerificationRecords()
  },
}
