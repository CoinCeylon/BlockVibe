import { FEATURE_FLAGS, isIntegrationMode } from '../../config/featureFlags'
import type {
  AuditorProcurementRecordSummary,
  AuditorTenderEventsPage,
  AuditorTenderRecordsSummary,
  ProcurementAuditDetailData,
  SharedAuditEventRecord,
} from '../../types/audit'
import type {
  AuditorTenderEventsResponseDto,
  AuditorTenderRecordsResponseDto,
} from '../../types/auditApi'
import type { UserRole } from '../../types/common'
import {
  mapAuditorEventsDtoToPage,
  mapAuditorRecordsDtoToSummary,
} from '../../utils/auditorIntegration'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import { assertAuditorAccess, auditorApi } from '../api/auditorApi'
import {
  getAuditorEscrowTransactions as getDemoEscrowTransactions,
  getAuditorProcurementSummaries as getDemoSummaries,
  getAuditorVerificationRecords as getDemoVerificationRecords,
  getAuditRecords as getDemoAuditRecords,
  getProcurementAuditDetails as getDemoProcurementAuditDetails,
} from '../auditService'
import { tenderAdapter } from './tenderAdapter'

export function assertAuditorIntegrationEnabled(): void {
  if (!FEATURE_FLAGS.enableAuditorIntegration) {
    throw createModuleNotConfiguredError(
      'backend',
      'Proposed auditor oversight endpoints (GET /auditor/tenders/{id}/records, GET /auditor/tenders/{id}/events) are disabled by default (VITE_ENABLE_AUDITOR_INTEGRATION=false) until backend confirmation.',
    )
  }
}

export const auditAdapter = {
  isAuditorEndpointEnabled(): boolean {
    return FEATURE_FLAGS.enableAuditorIntegration
  },

  async getAuditorTenderOversightRecords(
    tenderId: string,
    options: { role?: UserRole | null; activeOrgId?: string | null } = {},
    signal?: AbortSignal,
  ): Promise<AuditorTenderRecordsSummary | null> {
    if (!isIntegrationMode()) {
      return null
    }

    assertAuditorIntegrationEnabled()
    assertAuditorAccess(options.role, options.activeOrgId)

    const dto = await auditorApi.getTenderAuditRecords(tenderId, signal)
    return mapAuditorRecordsDtoToSummary(dto, {
      isEndpointEnabled: true,
      isSimulated: false,
    })
  },

  async getAuditorTenderOversightEvents(
    tenderId: string,
    params?: { limit?: number; offset?: number },
    options: { role?: UserRole | null; activeOrgId?: string | null } = {},
    signal?: AbortSignal,
  ): Promise<AuditorTenderEventsPage | null> {
    if (!isIntegrationMode()) {
      return null
    }

    assertAuditorIntegrationEnabled()
    assertAuditorAccess(options.role, options.activeOrgId)

    const dto = await auditorApi.getTenderAuditEvents(tenderId, params, signal)
    return mapAuditorEventsDtoToPage(dto, { isSimulated: false })
  },

  buildDemoAuditorOversightRecords(input: {
    tenderId: string
    reference: string
    tenderStatus: string
  }): AuditorTenderRecordsSummary {
    const demoDto: AuditorTenderRecordsResponseDto = {
      tender_id: input.tenderId,
      reference: input.reference,
      tender_status: input.tenderStatus,
      rule_commitment: null,
      frozen_bid_set: null,
      accepted_bid_count: null,
      anchors: [],
      evaluation: null,
      verification: null,
      contract: null,
      escrow: null,
    }
    return mapAuditorRecordsDtoToSummary(demoDto, {
      isEndpointEnabled: false,
      isSimulated: true,
    })
  },

  buildDemoAuditorOversightEvents(input: {
    limit?: number
    offset?: number
  } = {}): AuditorTenderEventsPage {
    const demoDto: AuditorTenderEventsResponseDto = {
      items: [],
      limit: input.limit ?? 50,
      offset: input.offset ?? 0,
    }
    return mapAuditorEventsDtoToPage(demoDto, { isSimulated: true })
  },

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
