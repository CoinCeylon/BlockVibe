import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { quotationAdapter } from '../services/adapters/quotationAdapter'
import { isAppApiError } from '../services/api/apiErrors'
import { authSession } from '../services/api/authSession'
import type {
  QuotationBackendDocumentRecord,
  QuotationRecord,
} from '../types/quotation'
import { extractAuthErrorMessage } from '../utils/authErrors'
import {
  resolveQuotationPatchConflict,
  type QuotationPatchConflictResolution,
} from '../utils/quotationConflict'
import {
  validateQuotationPdfSelection,
  validateQuotationPdfSignature,
} from '../utils/quotationDocumentValidation'
import { useAuth } from './useAuth'

export function useQuotationDocuments(
  quotationId?: string,
  options: {
    onRevisionUpdated?: (
      quotationUpdatedAt: string,
      uploadedDoc: QuotationBackendDocumentRecord,
    ) => void
    onQuotationRefreshedAfterConflict?: (latest: QuotationRecord) => void
  } = {},
) {
  const { user, activeOrganization } = useAuth()
  const integrationMode = isIntegrationMode()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const canAccessDocuments =
    integrationMode &&
    Boolean(quotationId) &&
    Boolean(user) &&
    activeRole === 'supplier' &&
    Boolean(activeOrgId)

  const [documents, setDocuments] = useState<QuotationBackendDocumentRecord[]>([])
  const [isLoading, setIsLoading] = useState(canAccessDocuments)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgressPercent, setUploadProgressPercent] = useState<number | null>(
    null,
  )
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadSuccessMessage, setUploadSuccessMessage] = useState<string | null>(
    null,
  )
  const [conflictState, setConflictState] =
    useState<QuotationPatchConflictResolution | null>(null)

  useEffect(() => {
    const clear = () => {
      setDocuments([])
      setLoadError(null)
      setUploadError(null)
      setUploadSuccessMessage(null)
      setUploadProgressPercent(null)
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

  const refreshDocuments = useCallback(
    async (signal?: AbortSignal) => {
      if (!canAccessDocuments || !quotationId) {
        setDocuments([])
        setIsLoading(false)
        return []
      }

      setIsLoading(true)
      setLoadError(null)
      try {
        const list = await quotationAdapter.listSupplierQuotationDocuments(
          quotationId,
          { role: activeRole },
          signal,
        )
        setDocuments(list)
        return list
      } catch (err) {
        if (!signal?.aborted) {
          setLoadError(
            extractAuthErrorMessage(
              err,
              'Unable to load quotation PDF documents.',
            ),
          )
        }
        return []
      } finally {
        setIsLoading(false)
      }
    },
    [activeRole, canAccessDocuments, quotationId],
  )

  useEffect(() => {
    if (!canAccessDocuments || !quotationId) {
      return
    }

    const controller = new AbortController()
    let active = true

    quotationAdapter
      .listSupplierQuotationDocuments(
        quotationId,
        { role: activeRole },
        controller.signal,
      )
      .then((list) => {
        if (!active) return
        setDocuments(list)
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        setLoadError(
          extractAuthErrorMessage(
            err,
            'Unable to load quotation PDF documents.',
          ),
        )
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [activeOrgId, activeRole, canAccessDocuments, quotationId])

  const clearConflict = useCallback(() => {
    setConflictState(null)
    setUploadError(null)
  }, [])

  const uploadPdf = useCallback(
    async (
      file: File,
      expectedUpdatedAt?: string | null,
    ): Promise<QuotationBackendDocumentRecord | null> => {
      if (!canAccessDocuments || !quotationId || !user) {
        setUploadError(
          'Only authenticated supplier organizations can upload quotation PDFs.',
        )
        return null
      }

      if (isUploading) {
        return null
      }

      setUploadError(null)
      setUploadSuccessMessage(null)
      setConflictState(null)

      const selectionError = validateQuotationPdfSelection(
        file,
        documents.length,
        expectedUpdatedAt,
      )
      if (selectionError) {
        setUploadError(selectionError)
        return null
      }

      const signatureError = await validateQuotationPdfSignature(file)
      if (signatureError) {
        setUploadError(signatureError)
        return null
      }

      setIsUploading(true)
      setUploadProgressPercent(0)

      try {
        const result = await quotationAdapter.uploadSupplierQuotationDocument(
          quotationId,
          {
            file,
            filename: file.name,
            expectedUpdatedAt: expectedUpdatedAt as string,
          },
          {
            role: activeRole,
            onUploadProgress: (pct) => {
              setUploadProgressPercent(pct)
            },
          },
        )

        setDocuments((prev) => [
          result.document,
          ...prev.filter((d) => d.id !== result.document.id),
        ])
        options.onRevisionUpdated?.(result.quotationUpdatedAt, result.document)
        setUploadSuccessMessage(
          `Uploaded "${result.document.originalFilename}" cleanly. Draft revision token updated.`,
        )
        return result.document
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
          await refreshDocuments()
          setUploadError(resolution.message)
          return null
        }

        setUploadError(
          extractAuthErrorMessage(
            err,
            'Unable to upload PDF document. Check file constraints or retry.',
          ),
        )
        return null
      } finally {
        setIsUploading(false)
        setUploadProgressPercent(null)
      }
    },
    [
      activeRole,
      canAccessDocuments,
      documents.length,
      isUploading,
      options,
      quotationId,
      refreshDocuments,
      user,
    ],
  )

  return {
    documents,
    isLoading,
    loadError,
    isUploading,
    uploadProgressPercent,
    uploadError,
    uploadSuccessMessage,
    conflictState,
    canAccessDocuments,
    clearConflict,
    refreshDocuments,
    uploadPdf,
  }
}
