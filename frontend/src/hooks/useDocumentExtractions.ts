import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { quotationAdapter } from '../services/adapters/quotationAdapter'
import { isAppApiError } from '../services/api/apiErrors'
import { authSession } from '../services/api/authSession'
import type {
  QuotationBackendDocumentRecord,
  QuotationExtractionAttempt,
  QuotationRecord,
} from '../types/quotation'
import type { Tender } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import {
  resolveQuotationPatchConflict,
  type QuotationPatchConflictResolution,
} from '../utils/quotationConflict'
import { getDocumentExtractionEligibility } from '../utils/quotationExtraction'
import { useAuth } from './useAuth'

export function useDocumentExtractions(
  quotationId?: string,
  documents: QuotationBackendDocumentRecord[] = [],
  options: {
    quotation?: QuotationRecord | null
    linkedTender?: Tender | null
    onQuotationRefreshedAfterConflict?: (latest: QuotationRecord) => void
  } = {},
) {
  const { user, activeOrganization } = useAuth()
  const integrationMode = isIntegrationMode()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const canAccess =
    integrationMode &&
    Boolean(quotationId) &&
    Boolean(user) &&
    activeRole === 'supplier' &&
    Boolean(activeOrgId)

  const [attemptsByDocId, setAttemptsByDocId] = useState<
    Record<string, QuotationExtractionAttempt[]>
  >({})
  const [loadingDocIds, setLoadingDocIds] = useState<Record<string, boolean>>(
    {},
  )
  const [loadErrorByDocId, setLoadErrorByDocId] = useState<
    Record<string, string | null>
  >({})
  const [extractingDocId, setExtractingDocId] = useState<string | null>(null)
  const [extractErrorByDocId, setExtractErrorByDocId] = useState<
    Record<string, string | null>
  >({})
  const [conflictState, setConflictState] =
    useState<QuotationPatchConflictResolution | null>(null)

  useEffect(() => {
    const clear = () => {
      setAttemptsByDocId({})
      setLoadingDocIds({})
      setLoadErrorByDocId({})
      setExtractingDocId(null)
      setExtractErrorByDocId({})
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

  const fetchDocumentExtractions = useCallback(
    async (documentId: string, signal?: AbortSignal) => {
      if (!canAccess || !quotationId) return []
      setLoadingDocIds((prev) => ({ ...prev, [documentId]: true }))
      setLoadErrorByDocId((prev) => ({ ...prev, [documentId]: null }))

      try {
        const list = await quotationAdapter.listSupplierDocumentExtractions(
          quotationId,
          documentId,
          { role: activeRole },
          signal,
        )
        setAttemptsByDocId((prev) => ({ ...prev, [documentId]: list }))
        return list
      } catch (err) {
        if (!signal?.aborted) {
          setLoadErrorByDocId((prev) => ({
            ...prev,
            [documentId]: extractAuthErrorMessage(
              err,
              'Unable to load AI extraction history for this document.',
            ),
          }))
        }
        return []
      } finally {
        setLoadingDocIds((prev) => ({ ...prev, [documentId]: false }))
      }
    },
    [activeRole, canAccess, quotationId],
  )

  const documentIdsKey = documents.map((d) => d.id).join(',')

  useEffect(() => {
    if (!canAccess || !quotationId || documents.length === 0) {
      return
    }

    const controller = new AbortController()
    let active = true

    Promise.allSettled(
      documents.map(async (doc) => {
        const list = await quotationAdapter.listSupplierDocumentExtractions(
          quotationId,
          doc.id,
          { role: activeRole },
          controller.signal,
        )
        return { documentId: doc.id, list }
      }),
    ).then((results) => {
      if (!active || controller.signal.aborted) return

      const nextAttempts: Record<string, QuotationExtractionAttempt[]> = {}
      const nextErrors: Record<string, string | null> = {}

      results.forEach((res, idx) => {
        const docId = documents[idx].id
        if (res.status === 'fulfilled') {
          nextAttempts[docId] = res.value.list
          nextErrors[docId] = null
        } else {
          nextErrors[docId] = extractAuthErrorMessage(
            res.reason,
            'Unable to load extraction history.',
          )
        }
      })

      setAttemptsByDocId((prev) => ({ ...prev, ...nextAttempts }))
      setLoadErrorByDocId((prev) => ({ ...prev, ...nextErrors }))
    })

    return () => {
      active = false
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeOrgId, activeRole, canAccess, documentIdsKey, quotationId])

  const triggerExtraction = useCallback(
    async (
      documentId: string,
      expectedUpdatedAt?: string | null,
    ): Promise<QuotationExtractionAttempt | null> => {
      if (!canAccess || !quotationId || !user) {
        return null
      }
      if (extractingDocId !== null) {
        return null
      }

      const currentAttempts = attemptsByDocId[documentId] ?? []
      const eligibility = getDocumentExtractionEligibility({
        quotation: options.quotation,
        linkedTender: options.linkedTender,
        attempts: currentAttempts,
        activeRole,
        activeOrganizationId: activeOrgId,
      })

      if (!eligibility.canExtract) {
        setExtractErrorByDocId((prev) => ({
          ...prev,
          [documentId]:
            eligibility.reason ?? 'Extraction is unavailable for this document.',
        }))
        return null
      }

      const revisionToken =
        expectedUpdatedAt ??
        options.quotation?.rawUpdatedAt ??
        options.quotation?.updatedAt

      if (!revisionToken || !revisionToken.trim()) {
        setExtractErrorByDocId((prev) => ({
          ...prev,
          [documentId]:
            'Latest quotation revision timestamp (updated_at) is required. Reload before extraction.',
        }))
        return null
      }

      setExtractingDocId(documentId)
      setConflictState(null)
      setExtractErrorByDocId((prev) => ({ ...prev, [documentId]: null }))

      try {
        const attempt = await quotationAdapter.extractSupplierDocument(
          quotationId,
          documentId,
          revisionToken,
          { role: activeRole },
        )

        setAttemptsByDocId((prev) => {
          const existing = prev[documentId] ?? []
          return {
            ...prev,
            [documentId]: [
              attempt,
              ...existing.filter((a) => a.extractionId !== attempt.extractionId),
            ],
          }
        })

        // Refresh full list so attempt history reflects newest-first server ordering
        await fetchDocumentExtractions(documentId)
        return attempt
      } catch (err) {
        if (isAppApiError(err) && err.details.statusCode === 409) {
          const resolution = await resolveQuotationPatchConflict({
            error: err,
            fetchLatest: async () => {
              const res = await quotationAdapter.getSupplierQuotationDetails(
                quotationId,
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
          await fetchDocumentExtractions(documentId)
          setExtractErrorByDocId((prev) => ({
            ...prev,
            [documentId]: resolution.message,
          }))
          return null
        }

        setExtractErrorByDocId((prev) => ({
          ...prev,
          [documentId]: extractAuthErrorMessage(
            err,
            'Unable to run AI document extraction.',
          ),
        }))
        return null
      } finally {
        setExtractingDocId(null)
      }
    },
    [
      activeOrgId,
      activeRole,
      attemptsByDocId,
      canAccess,
      extractingDocId,
      fetchDocumentExtractions,
      options,
      quotationId,
      user,
    ],
  )

  return {
    attemptsByDocId,
    loadingDocIds,
    loadErrorByDocId,
    extractingDocId,
    extractErrorByDocId,
    conflictState,
    clearConflict: () => setConflictState(null),
    refreshDocumentExtractions: fetchDocumentExtractions,
    triggerExtraction,
  }
}
