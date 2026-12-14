import { FEATURE_FLAGS, isIntegrationMode } from '../../config/featureFlags'
import type { UserRole } from '../../types/common'
import type {
  Tender,
  TenderClosureStatus,
  TenderFormValues,
  TenderPublicationStatus,
} from '../../types/tender'
import type { TenderListQueryParams } from '../../types/tenderApi'
import {
  mapCloseTenderRequest,
  mapClosureStatusDtoToDomain,
} from '../../utils/tenderClosure'
import {
  mapCancelTenderRequest,
  mapFormValuesToCreateRequest,
  mapFormValuesToUpdateRequest,
  mapPublicationStatusDtoToDomain,
  mapPublishTenderRequest,
  mapTenderDetailDtoToTender,
  mapTenderSummaryDtoToTender,
} from '../../utils/tenderMappers'
import { AppApiError, createModuleNotConfiguredError } from '../api/apiErrors'
import { authSession } from '../api/authSession'
import { tenderApi } from '../api/tenderApi'
import { assertBuyerPublicationAccess } from '../api/tenderApiCore'
import {
  cancelTender as cancelDemoTender,
  createTender as createDemoTender,
  deleteDraft as deleteDemoDraft,
  duplicateTenderAsDraft as duplicateDemoTender,
  getAvailableTenders as getDemoAvailableTenders,
  getProcurementActivities as getDemoProcurementActivities,
  getTenderById as getDemoTenderById,
  getTenders as getDemoTenders,
  publishTender as publishDemoTender,
  updateTender as updateDemoTender,
} from '../tenderService'
import type { ProcurementActivityItem } from '../../types/procurement'

export interface PaginatedTenderResult {
  items: Tender[]
  limit: number
  offset: number
  hasMore: boolean
}

function assertTenderClosureEndpointEnabled(): void {
  if (
    !FEATURE_FLAGS.enableBackendApi ||
    !FEATURE_FLAGS.enableTenderClosureIntegration
  ) {
    throw createModuleNotConfiguredError(
      'backend',
      'Confirmed tender closure endpoints (POST /tenders/{tender_id}/close, GET /tenders/{tender_id}/closure) remain disabled by default (VITE_ENABLE_TENDER_CLOSURE=false) until coordinated integration approval.',
    )
  }
}

function assertActiveOrganizationContext(): string {
  const orgId = authSession.getActiveOrganizationId()
  if (!orgId) {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'An active verified organization context is required for tender operations.',
      statusCode: 403,
      moduleName: 'Backend Tenders',
      retryable: false,
    })
  }
  return orgId
}

export const tenderAdapter = {
  async listTendersPage(
    query: TenderListQueryParams = {},
    organizationName?: string,
    signal?: AbortSignal,
  ): Promise<PaginatedTenderResult> {
    const limit = Math.min(100, Math.max(1, Math.trunc(query.limit ?? 50)))
    const offset = Math.max(0, Math.trunc(query.offset ?? 0))

    if (!isIntegrationMode()) {
      const demoAll = await getDemoTenders()
      const slice = demoAll.slice(offset, offset + limit)
      return {
        items: slice,
        limit,
        offset,
        hasMore: offset + slice.length < demoAll.length,
      }
    }

    const activeOrgId = assertActiveOrganizationContext()
    const summaries = await tenderApi.listTenders({ limit, offset }, signal)
    const items = summaries.map((dto) =>
      mapTenderSummaryDtoToTender(
        dto,
        dto.buyer_organization_id === activeOrgId ? organizationName : undefined,
      ),
    )

    return {
      items,
      limit,
      offset,
      hasMore: summaries.length === limit,
    }
  },

  async getTenders(
    organizationName?: string,
    signal?: AbortSignal,
  ): Promise<Tender[]> {
    if (!isIntegrationMode()) {
      return getDemoTenders()
    }
    const page = await this.listTendersPage(
      { limit: 50, offset: 0 },
      organizationName,
      signal,
    )
    return page.items
  },

  async getAvailableTenders(signal?: AbortSignal): Promise<Tender[]> {
    if (!isIntegrationMode()) {
      return getDemoAvailableTenders()
    }
    const page = await this.listTendersPage({ limit: 50, offset: 0 }, undefined, signal)
    return page.items
  },

  async getTenderById(
    id: string,
    organizationName?: string,
    signal?: AbortSignal,
  ): Promise<Tender | null> {
    if (!isIntegrationMode()) {
      return getDemoTenderById(id)
    }

    const activeOrgId = assertActiveOrganizationContext()
    const dto = await tenderApi.getTenderById(id, signal)
    return mapTenderDetailDtoToTender(
      dto,
      dto.buyer_organization_id === activeOrgId ? organizationName : undefined,
    )
  },

  async getProcurementActivities(): Promise<ProcurementActivityItem[]> {
    if (isIntegrationMode()) {
      // Dedicated tender activity/audit feed API is not yet exposed in Stage 2.
      return []
    }
    return getDemoProcurementActivities()
  },

  async createDraftTender(
    values: TenderFormValues,
    publishNow: boolean,
    organizationName?: string,
    signal?: AbortSignal,
  ): Promise<Tender> {
    if (!isIntegrationMode()) {
      return createDemoTender(values, publishNow)
    }

    if (publishNow) {
      throw createModuleNotConfiguredError(
        'backend',
        'Tender publication endpoint is not implemented yet in Integration Mode. Save as Draft instead.',
      )
    }

    const activeOrgId = assertActiveOrganizationContext()
    const payload = mapFormValuesToCreateRequest(values)
    const created = await tenderApi.createDraft(payload, signal)
    return mapTenderDetailDtoToTender(
      created,
      created.buyer_organization_id === activeOrgId
        ? organizationName
        : undefined,
    )
  },

  async updateDraftTender(
    id: string,
    values: TenderFormValues,
    baselineTender?: Tender,
    organizationName?: string,
    signal?: AbortSignal,
  ): Promise<Tender> {
    if (!isIntegrationMode()) {
      return updateDemoTender(id, values)
    }

    if (!baselineTender) {
      throw new Error('Latest backend tender state is required before updating.')
    }
    if (
      baselineTender.status !== 'Draft' ||
      Boolean(baselineTender.ruleCommitment)
    ) {
      throw new AppApiError({
        code: 'CONFLICT',
        message: 'Only uncommitted Draft tenders can be updated.',
        statusCode: 409,
        moduleName: 'Backend Tenders',
        retryable: false,
      })
    }

    const activeOrgId = assertActiveOrganizationContext()
    const payload = mapFormValuesToUpdateRequest(values, baselineTender)
    const updated = await tenderApi.updateDraft(id, payload, signal)
    return mapTenderDetailDtoToTender(
      updated,
      updated.buyer_organization_id === activeOrgId
        ? organizationName
        : undefined,
    )
  },

  async cancelDraftTender(
    id: string,
    expectedRuleVersion?: number,
    reason = 'Procurement requirements changed.',
    organizationName?: string,
    signal?: AbortSignal,
  ): Promise<Tender> {
    if (!isIntegrationMode()) {
      return cancelDemoTender(id)
    }

    if (typeof expectedRuleVersion !== 'number' || expectedRuleVersion < 1) {
      throw new Error('Current rule_version is required to cancel a draft tender.')
    }

    const activeOrgId = assertActiveOrganizationContext()
    const payload = mapCancelTenderRequest(expectedRuleVersion, reason)
    const cancelled = await tenderApi.cancelDraft(id, payload, signal)
    return mapTenderDetailDtoToTender(
      cancelled,
      cancelled.buyer_organization_id === activeOrgId
        ? organizationName
        : undefined,
    )
  },

  async publishDraftTender(id: string): Promise<Tender> {
    if (isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Integration Mode requires publishTenderOperation with expected_rule_version.',
      )
    }
    return publishDemoTender(id)
  },

  async publishTenderOperation(
    tenderId: string,
    expectedRuleVersion: number,
    options: { role?: UserRole | null } = {},
    signal?: AbortSignal,
  ): Promise<TenderPublicationStatus> {
    if (!isIntegrationMode()) {
      const published = await publishDemoTender(tenderId)
      return {
        tenderId: published.id,
        tenderStatus: published.status,
        ruleVersion: published.ruleVersion ?? 1,
        publicationState: 'PUBLISHED',
        ruleCommitment: published.ruleCommitment ?? null,
        operationId: null,
        operationState: null,
        anchorStatus: 'confirmed',
        cardanoTxId: null,
        confirmations: 0,
        network: 'demo',
        explorerUrl: null,
        submissionDeadline: published.submissionDeadline,
        publishedAt: published.publishedAt ?? null,
        deadlinePassed: false,
      }
    }

    assertBuyerPublicationAccess(options.role)
    const payload = mapPublishTenderRequest(expectedRuleVersion)
    const dto = await tenderApi.publishTender(tenderId, payload, signal)
    return mapPublicationStatusDtoToDomain(dto)
  },

  async duplicateDraftTender(id: string): Promise<Tender> {
    if (isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Draft duplication requires manual draft creation in Integration Mode.',
      )
    }
    return duplicateDemoTender(id)
  },

  async deleteDraftTender(id: string): Promise<void> {
    if (isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Hard deletion is not supported by the backend Tender API. Cancel Draft instead.',
      )
    }
    return deleteDemoDraft(id)
  },

  async getTenderPublicationStatus(
    tenderId: string,
    options: { role?: UserRole | null } = {},
    signal?: AbortSignal,
  ): Promise<TenderPublicationStatus | null> {
    if (!isIntegrationMode()) {
      return null
    }

    assertBuyerPublicationAccess(options.role)
    const dto = await tenderApi.getPublicationStatus(tenderId, signal)
    return mapPublicationStatusDtoToDomain(dto)
  },

  async getTenderClosureStatus(
    tenderId: string,
    options: { role?: UserRole | null } = {},
    signal?: AbortSignal,
  ): Promise<TenderClosureStatus | null> {
    if (!isIntegrationMode()) {
      return null
    }

    assertTenderClosureEndpointEnabled()
    assertBuyerPublicationAccess(options.role)
    const dto = await tenderApi.getClosureStatus(tenderId, signal)
    return mapClosureStatusDtoToDomain(dto)
  },

  async closeTenderOperation(
    tenderId: string,
    expectedRuleVersion: number,
    options: { role?: UserRole | null } = {},
    signal?: AbortSignal,
  ): Promise<TenderClosureStatus> {
    if (!isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Demo Mode uses simulated local closure rather than the backend /close endpoint.',
      )
    }

    assertTenderClosureEndpointEnabled()
    assertBuyerPublicationAccess(options.role)
    const payload = mapCloseTenderRequest(expectedRuleVersion)
    const dto = await tenderApi.closeTender(tenderId, payload, signal)
    return mapClosureStatusDtoToDomain(dto)
  },
}
