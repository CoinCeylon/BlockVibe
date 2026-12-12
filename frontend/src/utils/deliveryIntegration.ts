import { isAppApiError } from '../services/api/apiErrors'
import type { UserRole } from '../types/common'
import type {
  BackendDeliveryStatus,
  BackendDeliverySummary,
  BackendInspectionDecision,
  BackendInspectionSummary,
} from '../types/delivery'
import type {
  ContractDeliveryCreateRequestDto,
  ContractDeliveryResponseDto,
  DeliveryInspectionResponseDto,
  DeliveryInspectRequestDto,
} from '../types/deliveryApi'
import { extractAuthErrorMessage } from './authErrors'

export const DELIVERY_INTEGRATION_TIMEOUT_MS = 60_000

export function normalizeBackendDeliveryStatus(
  rawStatus: string | null | undefined,
): BackendDeliveryStatus {
  const normalized =
    typeof rawStatus === 'string' ? rawStatus.trim().toLowerCase() : ''
  if (normalized === 'accepted') return 'accepted'
  if (normalized === 'rejected') return 'rejected'
  return 'submitted'
}

export function normalizeInspectionDecision(
  rawDecision: string | null | undefined,
): BackendInspectionDecision | null {
  const normalized =
    typeof rawDecision === 'string' ? rawDecision.trim().toLowerCase() : ''
  if (normalized === 'accepted') return 'accepted'
  if (normalized === 'rejected') return 'rejected'
  return null
}

function normalizeOptionalString(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export interface CreateDeliveryRequestInput {
  deliveryReference: string | null | undefined
  deliveryDate: string | null | undefined
  deliveredItems: Array<{
    tenderItemId: string
    quantity: number
  }>
  expectedItems?: Array<{
    tenderItemId: string
    quantity: number
  }>
  notes?: string | null
}

export function mapCreateDeliveryRequest(
  input: CreateDeliveryRequestInput,
): ContractDeliveryCreateRequestDto {
  const deliveryReference =
    typeof input.deliveryReference === 'string'
      ? input.deliveryReference.trim()
      : ''
  if (!deliveryReference) {
    throw new Error('Delivery reference is required.')
  }

  const deliveryDate =
    typeof input.deliveryDate === 'string' ? input.deliveryDate.trim() : ''
  if (!deliveryDate || Number.isNaN(Date.parse(deliveryDate))) {
    throw new Error('A valid delivery date is required.')
  }

  if (!Array.isArray(input.deliveredItems) || input.deliveredItems.length === 0) {
    throw new Error('At least one delivered tender item is required.')
  }

  const seenItemIds = new Set<string>()
  const normalizedItems = input.deliveredItems.map((item) => {
    const tenderItemId =
      typeof item.tenderItemId === 'string' ? item.tenderItemId.trim() : ''
    if (!tenderItemId) {
      throw new Error('Each delivered item must include a valid tender_item_id.')
    }
    if (seenItemIds.has(tenderItemId)) {
      throw new Error(`Duplicate tender_item_id in delivered_items: ${tenderItemId}`)
    }
    seenItemIds.add(tenderItemId)

    if (
      typeof item.quantity !== 'number' ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1
    ) {
      throw new Error(
        `Delivered quantity for item ${tenderItemId} must be a positive whole integer.`,
      )
    }

    return {
      tender_item_id: tenderItemId,
      quantity: item.quantity,
    }
  })

  if (Array.isArray(input.expectedItems) && input.expectedItems.length > 0) {
    if (normalizedItems.length !== input.expectedItems.length) {
      throw new Error(
        'One complete delivery is required for all contracted items; partial delivery settlement is not supported.',
      )
    }
    const byId = new Map(
      normalizedItems.map((item) => [item.tender_item_id, item.quantity]),
    )
    for (const expected of input.expectedItems) {
      const deliveredQty = byId.get(expected.tenderItemId)
      if (deliveredQty === undefined) {
        throw new Error(
          `Missing contracted tender_item_id "${expected.tenderItemId}". One complete delivery is required.`,
        )
      }
      if (deliveredQty !== expected.quantity) {
        throw new Error(
          `Item ${expected.tenderItemId} requires complete delivery quantity ${expected.quantity} (received ${deliveredQty}). Partial delivery settlement is not supported.`,
        )
      }
    }
  }

  const notes = normalizeOptionalString(input.notes)

  return notes
    ? {
        delivery_reference: deliveryReference,
        delivery_date: deliveryDate,
        delivered_items: normalizedItems,
        notes,
      }
    : {
        delivery_reference: deliveryReference,
        delivery_date: deliveryDate,
        delivered_items: normalizedItems,
      }
}

export interface InspectDeliveryRequestInput {
  decision: BackendInspectionDecision
  inspectionResults: Array<{
    tenderItemId: string
    quantityAccepted: number
    passed: boolean
  }>
  expectedDeliveredItems?: Array<{
    tenderItemId: string
    quantity: number
  }>
  notes?: string | null
}

export function mapInspectDeliveryRequest(
  input: InspectDeliveryRequestInput,
): DeliveryInspectRequestDto {
  const decision = normalizeInspectionDecision(input.decision)
  if (!decision) {
    throw new Error('Inspection decision must be "accepted" or "rejected".')
  }

  const notes = normalizeOptionalString(input.notes)
  if (decision === 'rejected' && !notes) {
    throw new Error(
      'Explanatory inspection notes are required when rejecting a delivery.',
    )
  }

  if (
    !Array.isArray(input.inspectionResults) ||
    input.inspectionResults.length === 0
  ) {
    throw new Error(
      'Inspection results must include at least one inspected tender item.',
    )
  }

  const seenItemIds = new Set<string>()
  const normalizedResults = input.inspectionResults.map((row) => {
    const tenderItemId =
      typeof row.tenderItemId === 'string' ? row.tenderItemId.trim() : ''
    if (!tenderItemId) {
      throw new Error(
        'Each inspection result must include a valid tender_item_id.',
      )
    }
    if (seenItemIds.has(tenderItemId)) {
      throw new Error(`Duplicate tender_item_id in inspection_results: ${tenderItemId}`)
    }
    seenItemIds.add(tenderItemId)

    if (
      typeof row.quantityAccepted !== 'number' ||
      !Number.isSafeInteger(row.quantityAccepted) ||
      row.quantityAccepted < 0
    ) {
      throw new Error(
        `quantity_accepted for item ${tenderItemId} must be a nonnegative whole integer.`,
      )
    }

    return {
      tender_item_id: tenderItemId,
      quantity_accepted: row.quantityAccepted,
      passed: Boolean(row.passed),
    }
  })

  if (
    Array.isArray(input.expectedDeliveredItems) &&
    input.expectedDeliveredItems.length > 0
  ) {
    const byId = new Map(
      normalizedResults.map((r) => [r.tender_item_id, r]),
    )
    for (const delivered of input.expectedDeliveredItems) {
      const inspected = byId.get(delivered.tenderItemId)
      if (!inspected) {
        throw new Error(
          `Inspection result missing for delivered item ${delivered.tenderItemId}.`,
        )
      }
      if (inspected.quantity_accepted > delivered.quantity) {
        throw new Error(
          `Accepted quantity (${inspected.quantity_accepted}) cannot exceed delivered quantity (${delivered.quantity}) for item ${delivered.tenderItemId}.`,
        )
      }
      if (decision === 'accepted') {
        if (!inspected.passed || inspected.quantity_accepted !== delivered.quantity) {
          throw new Error(
            `Cannot mark delivery "accepted" unless all items pass and match complete quantity (${delivered.quantity}) for item ${delivered.tenderItemId}.`,
          )
        }
      }
    }
  } else if (decision === 'accepted') {
    for (const item of normalizedResults) {
      if (!item.passed || item.quantity_accepted < 1) {
        throw new Error(
          `Cannot mark delivery "accepted" when item ${item.tender_item_id} failed inspection or has zero accepted quantity.`,
        )
      }
    }
  }

  return notes
    ? {
        decision,
        inspection_results: normalizedResults,
        notes,
      }
    : {
        decision,
        inspection_results: normalizedResults,
      }
}

export function hasActiveOrAcceptedDelivery(
  deliveries: Array<{ status: BackendDeliveryStatus }>,
): boolean {
  return deliveries.some(
    (d) => d.status === 'submitted' || d.status === 'accepted',
  )
}

export function mapDeliveryDtoToSummary(
  dto: ContractDeliveryResponseDto,
  options: {
    isEndpointEnabled?: boolean
    activeRole?: UserRole | null
    isSimulated?: boolean
  } = {},
): BackendDeliverySummary {
  const status = normalizeBackendDeliveryStatus(dto.status)
  const isEndpointEnabled = options.isEndpointEnabled ?? true
  const isSimulated = Boolean(options.isSimulated)
  const items = Array.isArray(dto.delivered_items)
    ? dto.delivered_items.map((item) => ({
        tenderItemId: item.tender_item_id,
        quantity: item.quantity,
        requiredQuantity: item.required_quantity ?? null,
      }))
    : []

  return {
    deliveryId: dto.delivery_id,
    contractId: dto.contract_id,
    tenderId: normalizeOptionalString(dto.tender_id),
    supplierOrganizationId: normalizeOptionalString(dto.supplier_organization_id),
    deliveryReference: dto.delivery_reference,
    deliveryDate: dto.delivery_date,
    deliveredItems: items,
    notes: normalizeOptionalString(dto.notes),
    status,
    contractStatus: normalizeOptionalString(dto.contract_status),
    escrowReleaseEligible: Boolean(dto.escrow_release_eligible),
    submittedAt: normalizeOptionalString(dto.submitted_at),
    updatedAt: normalizeOptionalString(dto.updated_at),
    isEndpointEnabled,
    canSubmitAnother:
      isEndpointEnabled &&
      options.activeRole === 'supplier' &&
      status === 'rejected',
    canInspect:
      isEndpointEnabled &&
      options.activeRole === 'buyer' &&
      status === 'submitted',
    isSimulated,
  }
}

export function mapInspectionDtoToSummary(
  dto: DeliveryInspectionResponseDto,
  options: {
    isEndpointEnabled?: boolean
    isSimulated?: boolean
  } = {},
): BackendInspectionSummary {
  const status = normalizeBackendDeliveryStatus(dto.status)
  const decision = normalizeInspectionDecision(dto.decision)
  const results = Array.isArray(dto.inspection_results)
    ? dto.inspection_results.map((item) => ({
        tenderItemId: item.tender_item_id,
        quantityAccepted: item.quantity_accepted,
        passed: Boolean(item.passed),
      }))
    : []

  return {
    inspectionId: normalizeOptionalString(dto.inspection_id),
    deliveryId: dto.delivery_id,
    contractId: dto.contract_id,
    decision,
    status,
    inspectionResults: results,
    notes: normalizeOptionalString(dto.notes),
    contractStatus: normalizeOptionalString(dto.contract_status),
    escrowReleaseEligible: Boolean(dto.escrow_release_eligible),
    autoReleasesEscrow: false,
    inspectedAt: normalizeOptionalString(dto.inspected_at),
    inspectedBy: normalizeOptionalString(dto.inspected_by),
    isEndpointEnabled: options.isEndpointEnabled ?? true,
    isSimulated: Boolean(options.isSimulated),
  }
}

export function shouldRefreshDeliveryAfterError(error: unknown): boolean {
  if (!isAppApiError(error)) return false
  if (
    error.details.code === 'TIMEOUT' ||
    error.details.code === 'NETWORK_ERROR' ||
    error.details.code === 'SERVICE_UNAVAILABLE' ||
    error.details.code === 'CONFLICT' ||
    error.details.code === 'SERVER_ERROR'
  ) {
    return true
  }
  const status = error.details.statusCode
  return status === 409 || status === 503
}

export function formatDeliveryIntegrationError(
  error: unknown,
  fallback: string,
): string {
  if (isAppApiError(error)) {
    if (error.details.statusCode === 409 || error.details.code === 'CONFLICT') {
      return `Delivery state conflict / duplicate prevented (HTTP 409): ${error.details.message}`
    }
    if (error.details.statusCode === 403 || error.details.code === 'FORBIDDEN') {
      return `Not authorized for delivery or inspection action (HTTP 403): ${error.details.message}`
    }
    if (
      error.details.statusCode === 503 ||
      error.details.code === 'SERVICE_UNAVAILABLE'
    ) {
      return `Delivery service unavailable (HTTP 503): ${error.details.message}`
    }
  }
  return extractAuthErrorMessage(error, fallback)
}
