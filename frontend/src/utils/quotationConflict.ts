import { isAppApiError } from '../services/api/apiErrors'
import type { QuotationRecord } from '../types/quotation'
import { extractAuthErrorMessage } from './authErrors'

export type QuotationConflictKind =
  | 'stale_revision'
  | 'non_editable'
  | 'deadline_passed'
  | 'item_removal_unsupported'
  | 'document_limit'
  | 'extraction_restricted'
  | 'other_conflict'

export interface QuotationPatchConflictResolution {
  kind: QuotationConflictKind
  message: string
  latestQuotation: QuotationRecord | null
  latestFetchError: string | null
  canContinueEditing: boolean
}

export function classifyQuotationConflict(
  detailMessage: string,
): QuotationConflictKind {
  const normalized = detailMessage.trim().toLowerCase()
  if (
    normalized.includes('quotation changed') ||
    normalized.includes('reload before editing') ||
    normalized.includes('reload before uploading') ||
    normalized.includes('reload before extraction') ||
    normalized.includes('reload before confirming') ||
    normalized.includes('stale')
  ) {
    return 'stale_revision'
  }
  if (
    normalized.includes('extraction already exists') ||
    normalized.includes('maximum extraction attempts') ||
    normalized.includes('document metadata is inconsistent') ||
    normalized.includes('extraction is not available for review')
  ) {
    return 'extraction_restricted'
  }
  if (
    normalized.includes('maximum') ||
    normalized.includes('five documents') ||
    normalized.includes('document identifier already exists')
  ) {
    return 'document_limit'
  }
  if (
    normalized.includes('no longer editable') ||
    normalized.includes('committed quotation') ||
    normalized.includes('already submitted') ||
    normalized.includes('cannot be confirmed') ||
    normalized.includes('already has a commitment') ||
    normalized.includes('confirmed')
  ) {
    return 'non_editable'
  }
  if (normalized.includes('deadline')) {
    return 'deadline_passed'
  }
  if (normalized.includes('removing quotation items')) {
    return 'item_removal_unsupported'
  }
  return 'other_conflict'
}

export async function resolveQuotationPatchConflict(params: {
  error: unknown
  fetchLatest: () => Promise<QuotationRecord | null>
}): Promise<QuotationPatchConflictResolution> {
  const detailMessage = extractAuthErrorMessage(
    params.error,
    'The quotation could not be saved due to a revision or workflow conflict.',
  )
  const kind = classifyQuotationConflict(detailMessage)

  let latestQuotation: QuotationRecord | null = null
  let latestFetchError: string | null = null

  try {
    latestQuotation = await params.fetchLatest()
    if (!latestQuotation) {
      latestFetchError =
        'The latest quotation version could not be retrieved or is no longer accessible.'
    }
  } catch (fetchErr) {
    if (isAppApiError(fetchErr) && fetchErr.details.statusCode === 404) {
      latestFetchError =
        'Quotation is no longer available or accessible for your supplier organization.'
    } else {
      latestFetchError = extractAuthErrorMessage(
        fetchErr,
        'Unable to reload the latest quotation details after the conflict.',
      )
    }
  }

  const isLatestStillEditableDraft = Boolean(
    latestQuotation &&
      latestQuotation.backendStatus === 'draft' &&
      !latestQuotation.confirmedBy &&
      !latestQuotation.submittedAt &&
      (latestQuotation.submissionSequence === null ||
        latestQuotation.submissionSequence === undefined),
  )

  const canContinueEditing =
    !latestFetchError &&
    isLatestStillEditableDraft &&
    kind !== 'deadline_passed' &&
    kind !== 'non_editable'

  return {
    kind,
    message: detailMessage,
    latestQuotation,
    latestFetchError,
    canContinueEditing,
  }
}
