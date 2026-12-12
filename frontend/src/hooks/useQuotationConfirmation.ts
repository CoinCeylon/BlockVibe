import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { quotationAdapter } from '../services/adapters/quotationAdapter'
import { isAppApiError } from '../services/api/apiErrors'
import { authSession } from '../services/api/authSession'
import type {
  QuotationBackendDocumentRecord,
  QuotationConfirmationResult,
  QuotationExtractionAttempt,
  QuotationRecord,
} from '../types/quotation'
import type { Tender } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import { getQuotationConfirmationEligibility } from '../utils/quotationConfirmation'
import {
  resolveQuotationPatchConflict,
  type QuotationPatchConflictResolution,
} from '../utils/quotationConflict'
import { useAuth } from './useAuth'

export function useQuotationConfirmation(
  quotation: QuotationRecord | null,
  linkedTender: Tender | null,
  options: {
    hasUnsavedEdits?: boolean
    onConfirmed?: (result: QuotationConfirmationResult) => void
    onQuotationRefreshedAfterConflict?: (latest: QuotationRecord) => void
  } = {},
) {
  const { user, activeOrganization } = useAuth()
  const integrationMode = isIntegrationMode()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const [acknowledged, setAcknowledged] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [confirmationResult, setConfirmationResult] =
    useState<QuotationConfirmationResult | null>(null)
  const [conflictState, setConflictState] =
    useState<QuotationPatchConflictResolution | null>(null)

  useEffect(() => {
    const clear = () => {
      setAcknowledged(false)
      setIsConfirming(false)
      setConfirmError(null)
      setConfirmationResult(null)
      setConflictState(null)
    }

    const unsubSession = authSession.subscribeSessionCleared(clear)
    const unsubOrg = authSession.subscribeOrganizationChanged(() => {
      clear()
    })

    return () => {
      unsubSession()
      unsubOrg()
    }
  }, [])

  const confirmQuotation = useCallback(
    async (
      selectedDocument: QuotationBackendDocumentRecord | null | undefined,
      selectedExtraction: QuotationExtractionAttempt | null | undefined,
    ): Promise<QuotationConfirmationResult | null> => {
      if (!integrationMode || !quotation || !user || isConfirming) {
        return null
      }

      const eligibility = getQuotationConfirmationEligibility({
        quotation,
        linkedTender,
        selectedDocument,
        selectedExtraction,
        acknowledged,
        hasUnsavedEdits: options.hasUnsavedEdits,
        activeRole,
        activeOrganizationId: activeOrgId,
      })

      if (!eligibility.confirmable || !selectedDocument || !selectedExtraction) {
        setConfirmError(
          eligibility.reason ??
            'All confirmation prerequisites must be satisfied before confirming.',
        )
        return null
      }

      const revisionToken = quotation.rawUpdatedAt ?? quotation.updatedAt
      if (!revisionToken || !revisionToken.trim()) {
        setConfirmError(
          'Exact quotation revision timestamp (updated_at) is required. Reload before confirming.',
        )
        return null
      }

      setIsConfirming(true)
      setConfirmError(null)
      setConflictState(null)

      try {
        const result = await quotationAdapter.confirmSupplierQuotation(
          quotation.id,
          {
            expectedUpdatedAt: revisionToken,
            documentId: selectedDocument.id,
            extractionId: selectedExtraction.extractionId,
            acknowledged: true,
          },
          { role: activeRole },
        )
        setConfirmationResult(result)
        options.onConfirmed?.(result)
        return result
      } catch (err) {
        if (isAppApiError(err) && err.details.statusCode === 409) {
          const resolution = await resolveQuotationPatchConflict({
            error: err,
            fetchLatest: async () => {
              const res = await quotationAdapter.getSupplierQuotationDetails(
                quotation.id,
                {
                  supplierId: user.id,
                  role: activeRole,
                },
              )
              return res.quotation
            },
          })
          setConflictState(resolution)
          if (resolution.latestQuotation) {
            options.onQuotationRefreshedAfterConflict?.(
              resolution.latestQuotation,
            )
          }
          setConfirmError(resolution.message)
          return null
        }

        setConfirmError(
          extractAuthErrorMessage(
            err,
            'Unable to confirm quotation. Check completeness requirements or retry.',
          ),
        )
        return null
      } finally {
        setIsConfirming(false)
      }
    },
    [
      acknowledged,
      activeOrgId,
      activeRole,
      integrationMode,
      isConfirming,
      linkedTender,
      options,
      quotation,
      user,
    ],
  )

  return {
    acknowledged,
    setAcknowledged,
    isConfirming,
    confirmError,
    confirmationResult,
    conflictState,
    clearConflict: () => setConflictState(null),
    confirmQuotation,
  }
}
