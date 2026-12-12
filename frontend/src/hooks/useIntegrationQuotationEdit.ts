import { useCallback, useEffect, useMemo, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { quotationAdapter } from '../services/adapters/quotationAdapter'
import { isAppApiError } from '../services/api/apiErrors'
import { authSession } from '../services/api/authSession'
import type {
  IntegrationQuotationEditDraft,
  IntegrationQuotationEditItem,
  QuotationConfirmationResult,
  QuotationExtractionResult,
  QuotationRecord,
} from '../types/quotation'
import type { Tender } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import {
  resolveQuotationPatchConflict,
  type QuotationPatchConflictResolution,
} from '../utils/quotationConflict'
import { validateIntegrationQuotationDraft, type IntegrationQuotationEditValidationResult } from '../utils/quotationEditValidation'
import { mergeExtractionResultIntoDraft } from '../utils/quotationExtraction'
import {
  createEmptyIntegrationEditItem,
  getIntegrationQuotationEditEligibility,
  mapQuotationRecordToEditDraft,
} from '../utils/quotationMappers'
import { useAuth } from './useAuth'

export function useIntegrationQuotationEdit(
  initialQuotation: QuotationRecord | null,
  linkedTender: Tender | null,
  onSavedQuotation?: (updated: QuotationRecord) => void,
) {
  const { user, activeOrganization } = useAuth()
  const integrationMode = isIntegrationMode()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const [latestQuotation, setLatestQuotation] =
    useState<QuotationRecord | null>(initialQuotation)
  const [draft, setDraft] = useState<IntegrationQuotationEditDraft | null>(() =>
    initialQuotation ? mapQuotationRecordToEditDraft(initialQuotation) : null,
  )
  const [validation, setValidation] =
    useState<IntegrationQuotationEditValidationResult>({
      isValid: true,
      formError: null,
      fieldErrors: {},
      itemErrors: {},
    })
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(
    null,
  )
  const [conflictState, setConflictState] =
    useState<QuotationPatchConflictResolution | null>(null)
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false)

  useEffect(() => {
    const resetAll = () => {
      setLatestQuotation(null)
      setDraft(null)
      setSaveError(null)
      setSaveSuccessMessage(null)
      setConflictState(null)
      setHasUnsavedEdits(false)
    }

    const unsubSession = authSession.subscribeSessionCleared(resetAll)
    const unsubOrg = authSession.subscribeOrganizationChanged(() => {
      resetAll()
    })

    return () => {
      unsubSession()
      unsubOrg()
    }
  }, [])

  const allowedTenderItemIds = useMemo(() => {
    if (!linkedTender || linkedTender.items.length === 0) {
      return null
    }
    return new Set(linkedTender.items.map((item) => item.id))
  }, [linkedTender])

  const eligibility = useMemo(
    () =>
      getIntegrationQuotationEditEligibility(latestQuotation, linkedTender, {
        activeRole,
        activeOrganizationId: activeOrgId,
      }),
    [activeOrgId, activeRole, latestQuotation, linkedTender],
  )

  const clearValidation = useCallback(() => {
    setValidation({
      isValid: true,
      formError: null,
      fieldErrors: {},
      itemErrors: {},
    })
  }, [])

  const applyAuthoritativeRevision = useCallback(
    (nextUpdatedAt: string) => {
      if (!nextUpdatedAt || !nextUpdatedAt.trim()) return
      setLatestQuotation((prev) =>
        prev
          ? {
              ...prev,
              updatedAt: nextUpdatedAt,
              rawUpdatedAt: nextUpdatedAt,
            }
          : prev,
      )
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              expectedUpdatedAt: nextUpdatedAt,
            }
          : prev,
      )
    },
    [],
  )

  const syncRefreshedQuotationFromServer = useCallback(
    (refreshed: QuotationRecord) => {
      setLatestQuotation(refreshed)
      setDraft((prev) => {
        if (!prev) return mapQuotationRecordToEditDraft(refreshed)
        const stillEditable =
          refreshed.backendStatus === 'draft' &&
          !refreshed.confirmedBy &&
          !refreshed.submittedAt &&
          (refreshed.submissionSequence === null ||
            refreshed.submissionSequence === undefined)
        if (!stillEditable) {
          return mapQuotationRecordToEditDraft(refreshed)
        }
        return {
          ...prev,
          expectedUpdatedAt: refreshed.rawUpdatedAt ?? refreshed.updatedAt,
          persistedItemCount: refreshed.backendItems?.length ?? prev.persistedItemCount,
        }
      })
      onSavedQuotation?.(refreshed)
    },
    [onSavedQuotation],
  )

  const applyExtractedResultToDraft = useCallback(
    (result: QuotationExtractionResult) => {
      setDraft((prev) =>
        prev ? mergeExtractionResultIntoDraft(prev, result) : prev,
      )
      setHasUnsavedEdits(true)
      setSaveError(null)
      setSaveSuccessMessage(
        'AI extracted values copied into the draft form below. Review and correct any highlighted fields, then click "Save Quotation Draft" to persist via PATCH.',
      )
      clearValidation()
    },
    [clearValidation],
  )

  const applyConfirmationToState = useCallback(
    (result: QuotationConfirmationResult) => {
      setLatestQuotation((prev) =>
        prev
          ? {
              ...prev,
              confirmedBy: result.confirmedBy,
              updatedAt: result.quotationUpdatedAt,
              rawUpdatedAt: result.quotationUpdatedAt,
            }
          : prev,
      )
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              expectedUpdatedAt: result.quotationUpdatedAt,
            }
          : prev,
      )
      setHasUnsavedEdits(false)
      setSaveError(null)
      setSaveSuccessMessage(
        'Quotation confirmed cleanly and locked awaiting sealed bid submission.',
      )
    },
    [],
  )

  const updateDraftField = useCallback(
    <K extends keyof IntegrationQuotationEditDraft>(
      key: K,
      value: IntegrationQuotationEditDraft[K],
    ) => {
      setDraft((prev) => (prev ? { ...prev, [key]: value } : prev))
      setHasUnsavedEdits(true)
      setSaveError(null)
      setSaveSuccessMessage(null)
      clearValidation()
    },
    [clearValidation],
  )

  const updateItem = useCallback(
    <K extends keyof IntegrationQuotationEditItem>(
      index: number,
      key: K,
      value: IntegrationQuotationEditItem[K],
    ) => {
      setDraft((prev) => {
        if (!prev) return prev
        const nextItems = prev.items.map((item, idx) =>
          idx === index ? { ...item, [key]: value } : item,
        )
        return { ...prev, items: nextItems }
      })
      setHasUnsavedEdits(true)
      setSaveError(null)
      setSaveSuccessMessage(null)
      clearValidation()
    },
    [clearValidation],
  )

  const appendNewItem = useCallback(
    (tenderItemId: string | null = null) => {
      setDraft((prev) => {
        if (!prev || prev.items.length >= 100) return prev
        return {
          ...prev,
          items: [...prev.items, createEmptyIntegrationEditItem(tenderItemId)],
        }
      })
      setHasUnsavedEdits(true)
      setSaveError(null)
      setSaveSuccessMessage(null)
      clearValidation()
    },
    [clearValidation],
  )

  const removeUnsavedItem = useCallback(
    (index: number) => {
      setDraft((prev) => {
        if (!prev) return prev
        // Previously persisted items (0..persistedItemCount - 1) cannot be removed.
        if (index < prev.persistedItemCount) {
          return prev
        }
        return {
          ...prev,
          items: prev.items.filter((_, idx) => idx !== index),
        }
      })
      setHasUnsavedEdits(true)
      setSaveError(null)
      setSaveSuccessMessage(null)
      clearValidation()
    },
    [clearValidation],
  )

  const applyLatestRevisionValues = useCallback(() => {
    if (!conflictState?.latestQuotation) return
    const updated = conflictState.latestQuotation
    setLatestQuotation(updated)
    setDraft(mapQuotationRecordToEditDraft(updated))
    onSavedQuotation?.(updated)
    setConflictState(null)
    setHasUnsavedEdits(false)
    setSaveError(null)
    clearValidation()
  }, [clearValidation, conflictState, onSavedQuotation])

  const keepLocalEditsAgainstLatestRevision = useCallback(() => {
    if (!conflictState?.latestQuotation || !conflictState.canContinueEditing) {
      return
    }
    const serverQuote = conflictState.latestQuotation
    setLatestQuotation(serverQuote)
    setDraft((prev) => {
      if (!prev) return mapQuotationRecordToEditDraft(serverQuote)
      const serverItems = serverQuote.backendItems ?? []
      return {
        ...prev,
        expectedUpdatedAt: serverQuote.rawUpdatedAt ?? serverQuote.updatedAt,
        persistedItemCount: serverItems.length,
      }
    })
    onSavedQuotation?.(serverQuote)
    setConflictState(null)
    setSaveError(null)
  }, [conflictState, onSavedQuotation])

  const saveDraft = useCallback(async (): Promise<QuotationRecord | null> => {
    if (!integrationMode || !latestQuotation || !draft || !user) {
      return null
    }
    if (isSaving) {
      return null
    }
    if (conflictState) {
      setSaveError(
        'Resolve the revision or workflow conflict notice above before saving again.',
      )
      return null
    }
    if (!eligibility.editable) {
      setSaveError(
        eligibility.reason ??
          'This quotation draft cannot be edited in its current state.',
      )
      return null
    }

    const nextValidation = validateIntegrationQuotationDraft(
      draft,
      allowedTenderItemIds,
    )
    setValidation(nextValidation)
    if (!nextValidation.isValid) {
      setSaveError(nextValidation.formError)
      return null
    }

    setIsSaving(true)
    setSaveError(null)
    setSaveSuccessMessage(null)

    try {
      const updated = await quotationAdapter.updateSupplierDraftQuotation(
        latestQuotation.id,
        draft,
        {
          role: activeRole,
          linkedTender,
        },
      )
      setLatestQuotation(updated)
      setDraft(mapQuotationRecordToEditDraft(updated))
      onSavedQuotation?.(updated)
      setHasUnsavedEdits(false)
      setSaveSuccessMessage(
        'Quotation draft saved cleanly against the latest server revision.',
      )
      return updated
    } catch (err) {
      if (isAppApiError(err) && err.details.statusCode === 409) {
        const resolution = await resolveQuotationPatchConflict({
          error: err,
          fetchLatest: async () => {
            const res = await quotationAdapter.getSupplierQuotationDetails(
              latestQuotation.id,
              {
                supplierId: user.id,
                role: activeRole,
              },
            )
            return res.quotation
          },
        })
        setConflictState(resolution)
        if (resolution.latestQuotation && !resolution.canContinueEditing) {
          setLatestQuotation(resolution.latestQuotation)
          onSavedQuotation?.(resolution.latestQuotation)
        }
        setSaveError(resolution.message)
        return null
      }

      setSaveError(
        extractAuthErrorMessage(err, 'Unable to save quotation draft changes.'),
      )
      return null
    } finally {
      setIsSaving(false)
    }
  }, [
    activeRole,
    allowedTenderItemIds,
    conflictState,
    draft,
    eligibility.editable,
    eligibility.reason,
    integrationMode,
    isSaving,
    latestQuotation,
    linkedTender,
    onSavedQuotation,
    user,
  ])

  return {
    latestQuotation,
    draft,
    setDraft,
    eligibility,
    validation,
    isSaving,
    saveError,
    saveSuccessMessage,
    conflictState,
    hasUnsavedEdits,
    updateDraftField,
    updateItem,
    appendNewItem,
    removeUnsavedItem,
    applyLatestRevisionValues,
    keepLocalEditsAgainstLatestRevision,
    applyAuthoritativeRevision,
    syncRefreshedQuotationFromServer,
    applyExtractedResultToDraft,
    applyConfirmationToState,
    saveDraft,
  }
}
