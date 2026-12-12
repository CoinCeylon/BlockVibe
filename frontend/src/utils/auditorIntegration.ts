import { isAppApiError } from '../services/api/apiErrors'
import type {
  AuditorEventSummary,
  AuditorTenderEventsPage,
  AuditorTenderRecordsSummary,
  BackendAnchorStatus,
  BackendAuditOutcome,
} from '../types/audit'
import type {
  AuditorTenderEventsResponseDto,
  AuditorTenderRecordsResponseDto,
} from '../types/auditApi'
import { extractAuthErrorMessage } from './authErrors'
import { isDemoAwardAuthorizationMode } from './contractAward'
import { formatLovelaceAsTestAda } from './contractEscrow'
import { minorUnitsToRupees } from './money'

export const DEFAULT_AUDITOR_EVENTS_LIMIT = 50
export const MAX_AUDITOR_EVENTS_LIMIT = 100

const CONFIDENTIAL_KEY_PATTERN =
  /\b(salt|blinding_factor|signing_key|skey|seed_phrase|mnemonic|private_key|storage_path|raw_payload|unit_price_minor)\b/i

export function normalizeAuditorEventsPagination(params?: {
  limit?: number
  offset?: number
}): { limit: number; offset: number } {
  const rawLimit = params?.limit
  const rawOffset = params?.offset
  const limit =
    typeof rawLimit === 'number' && Number.isInteger(rawLimit) && rawLimit >= 1
      ? Math.min(rawLimit, MAX_AUDITOR_EVENTS_LIMIT)
      : DEFAULT_AUDITOR_EVENTS_LIMIT
  const offset =
    typeof rawOffset === 'number' &&
    Number.isInteger(rawOffset) &&
    rawOffset >= 0
      ? rawOffset
      : 0
  return { limit, offset }
}

export function normalizeAnchorStatus(
  rawStatus: string | null | undefined,
): BackendAnchorStatus {
  const normalized =
    typeof rawStatus === 'string' ? rawStatus.trim().toLowerCase() : ''
  if (normalized === 'confirmed') return 'confirmed'
  if (normalized === 'failed') return 'failed'
  return 'pending'
}

export function normalizeAuditOutcome(
  rawOutcome: string | null | undefined,
): BackendAuditOutcome {
  const normalized =
    typeof rawOutcome === 'string' ? rawOutcome.trim().toLowerCase() : ''
  if (normalized === 'success' || normalized === 'completed' || normalized === 'passed') {
    return 'success'
  }
  if (normalized === 'failure' || normalized === 'failed' || normalized === 'error') {
    return 'failure'
  }
  return 'pending'
}

function normalizeOptionalString(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizeNonNegativeInt(value: number | null | undefined): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
    return value
  }
  return null
}

function sanitizeSafeExplorerUrl(
  rawUrl: string | null | undefined,
  isSimulated: boolean,
): string | null {
  if (isSimulated) return null
  const trimmed = normalizeOptionalString(rawUrl)
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' ? parsed.toString() : null
  } catch {
    return null
  }
}

export function redactConfidentialAuditText(
  rawText: string | null | undefined,
): string | null {
  const trimmed = normalizeOptionalString(rawText)
  if (!trimmed) return null
  if (CONFIDENTIAL_KEY_PATTERN.test(trimmed)) {
    return '[Redacted: confidential payload or key reference withheld from auditor display]'
  }
  return trimmed
}

export function mapAuditorRecordsDtoToSummary(
  dto: AuditorTenderRecordsResponseDto,
  options: { isEndpointEnabled?: boolean; isSimulated?: boolean } = {},
): AuditorTenderRecordsSummary {
  const isEndpointEnabled = options.isEndpointEnabled ?? true
  const isSimulated = Boolean(options.isSimulated)

  const anchors = Array.isArray(dto.anchors)
    ? dto.anchors.map((a) => ({
        anchorId: normalizeOptionalString(a.anchor_id),
        anchorType: normalizeOptionalString(a.anchor_type) ?? 'commitment',
        commitment: normalizeOptionalString(a.commitment),
        status: normalizeAnchorStatus(a.status),
        txHash:
          normalizeOptionalString(a.cardano_tx_id) ??
          normalizeOptionalString(a.tx_id),
        confirmations: normalizeNonNegativeInt(a.confirmations),
        network: normalizeOptionalString(a.network) ?? 'preprod',
        explorerUrl: sanitizeSafeExplorerUrl(a.explorer_url, isSimulated),
        createdAt: normalizeOptionalString(a.created_at),
        confirmedAt: normalizeOptionalString(a.confirmed_at),
      }))
    : []

  const evaluation = dto.evaluation
    ? {
        evaluationId: normalizeOptionalString(dto.evaluation.evaluation_id),
        status: dto.evaluation.status,
        evaluationMethod: normalizeOptionalString(
          dto.evaluation.evaluation_method,
        ),
        algorithmVersion: normalizeOptionalString(
          dto.evaluation.algorithm_version,
        ),
        winnerQuotationId: normalizeOptionalString(
          dto.evaluation.winner_quotation_id,
        ),
        winnerSupplierOrganizationId: normalizeOptionalString(
          dto.evaluation.winner_supplier_organization_id,
        ),
        evaluatedAt: normalizeOptionalString(dto.evaluation.evaluated_at),
      }
    : null

  const verification = dto.verification
    ? (() => {
        const source = normalizeOptionalString(
          dto.verification.verification_source,
        )
        return {
          verificationId: normalizeOptionalString(
            dto.verification.verification_id,
          ),
          status: dto.verification.status,
          verificationSource: source,
          isDemoAuthorized:
            isSimulated || isDemoAwardAuthorizationMode(source),
          proofRef: normalizeOptionalString(dto.verification.proof_ref),
          selectionStatus: normalizeOptionalString(
            dto.verification.selection_status,
          ),
          circuitVersion: normalizeOptionalString(
            dto.verification.circuit_version,
          ),
          network: normalizeOptionalString(dto.verification.network),
          midnightTxId: normalizeOptionalString(
            dto.verification.midnight_tx_id,
          ),
          generatedAt: normalizeOptionalString(dto.verification.generated_at),
          verifiedAt: normalizeOptionalString(dto.verification.verified_at),
          errorCode: normalizeOptionalString(dto.verification.error_code),
        }
      })()
    : null

  const contract = dto.contract
    ? (() => {
        const valueMinor = normalizeNonNegativeInt(
          dto.contract.contract_value_minor,
        )
        const authMode = normalizeOptionalString(
          dto.contract.authorization_mode,
        )
        return {
          contractId: dto.contract.contract_id,
          reference: dto.contract.reference,
          status: dto.contract.status,
          contractValueMinor: valueMinor,
          contractValueLkr:
            valueMinor !== null ? minorUnitsToRupees(valueMinor) : null,
          currency: normalizeOptionalString(dto.contract.currency) ?? 'LKR',
          authorizationMode: authMode,
          isDemoAuthorized:
            isSimulated || isDemoAwardAuthorizationMode(authMode),
          awardedAt: normalizeOptionalString(dto.contract.awarded_at),
          deliveryDueAt: normalizeOptionalString(dto.contract.delivery_due_at),
        }
      })()
    : null

  const escrow = dto.escrow
    ? (() => {
        const lovelace = normalizeNonNegativeInt(dto.escrow.amount_lovelace)
        return {
          escrowId: normalizeOptionalString(dto.escrow.escrow_id),
          status: dto.escrow.status,
          operationState: normalizeOptionalString(dto.escrow.operation_state),
          amountLovelace: lovelace,
          amountAdaDisplay: formatLovelaceAsTestAda(lovelace),
          network: normalizeOptionalString(dto.escrow.network) ?? 'preprod',
          lockTxId: normalizeOptionalString(dto.escrow.lock_tx_id),
          releaseTxId: normalizeOptionalString(dto.escrow.release_tx_id),
          refundTxId: normalizeOptionalString(dto.escrow.refund_tx_id),
          confirmations: normalizeNonNegativeInt(dto.escrow.confirmations),
          explorerUrl: sanitizeSafeExplorerUrl(
            dto.escrow.explorer_url,
            isSimulated,
          ),
          updatedAt: normalizeOptionalString(dto.escrow.updated_at),
        }
      })()
    : null

  return {
    tenderId: dto.tender_id,
    reference: dto.reference,
    tenderStatus: dto.tender_status,
    ruleCommitment: normalizeOptionalString(dto.rule_commitment),
    frozenBidSet: normalizeOptionalString(dto.frozen_bid_set),
    acceptedBidCount: normalizeNonNegativeInt(dto.accepted_bid_count),
    anchors,
    evaluation,
    verification,
    contract,
    escrow,
    isEndpointEnabled,
    isSimulated,
  }
}

export function mapAuditorEventsDtoToPage(
  dto: AuditorTenderEventsResponseDto,
  options: { isSimulated?: boolean } = {},
): AuditorTenderEventsPage {
  const isSimulated = Boolean(options.isSimulated)
  const limit =
    typeof dto.limit === 'number' && dto.limit > 0
      ? dto.limit
      : DEFAULT_AUDITOR_EVENTS_LIMIT
  const offset =
    typeof dto.offset === 'number' && dto.offset >= 0 ? dto.offset : 0

  const items: AuditorEventSummary[] = Array.isArray(dto.items)
    ? dto.items.map((item, idx) => ({
        eventId:
          normalizeOptionalString(item.event_id) ??
          normalizeOptionalString(item.id) ??
          `evt-${offset + idx}`,
        tenderId: item.tender_id,
        eventType: item.event_type,
        category: normalizeOptionalString(item.category) ?? 'Audit',
        outcome: normalizeAuditOutcome(item.outcome),
        actor: normalizeOptionalString(item.actor),
        timestamp: item.timestamp,
        description:
          redactConfidentialAuditText(item.summary ?? item.description) ??
          item.event_type,
        reference: normalizeOptionalString(item.reference),
        txHash:
          normalizeOptionalString(item.cardano_tx_id) ??
          normalizeOptionalString(item.tx_id),
        explorerUrl: sanitizeSafeExplorerUrl(item.explorer_url, isSimulated),
      }))
    : []

  return {
    items,
    limit,
    offset,
    hasNextPage: items.length === limit,
    hasPrevPage: offset > 0,
  }
}

export function formatAuditorIntegrationError(
  error: unknown,
  fallback: string,
): string {
  if (isAppApiError(error)) {
    const status = error.details.statusCode
    if (status === 401 || error.details.code === 'UNAUTHORIZED') {
      return `Auditor authentication required or session expired (HTTP 401): ${error.details.message}`
    }
    if (status === 403 || error.details.code === 'FORBIDDEN') {
      return `Organization-scoped auditor authorization denied (HTTP 403): ${error.details.message}`
    }
    if (status === 404 || error.details.code === 'NOT_FOUND') {
      return `Tender audit record not found or inaccessible to this auditor organization (HTTP 404): ${error.details.message}`
    }
    if (status === 503 || error.details.code === 'SERVICE_UNAVAILABLE') {
      return `Auditor oversight service unavailable (HTTP 503): ${error.details.message}`
    }
  }
  return extractAuthErrorMessage(error, fallback)
}
