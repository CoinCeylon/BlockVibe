import { useCallback, useEffect, useRef, useState } from 'react'
import { quotationAdapter } from '../services/adapters/quotationAdapter'
import { authSession } from '../services/api/authSession'
import type {
  QuotationBidSubmissionStatus,
  QuotationRecord,
} from '../types/quotation'
import type { Tender } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import {
  getQuotationBidSubmissionEligibility,
  shouldRefreshSubmissionAfterError,
} from '../utils/quotationSubmission'
import { useAuth } from './useAuth'
import { useIntegrationMode } from './useIntegrationMode'

export interface UseQuotationSubmissionOptions {
  onAccepted?: (result: QuotationBidSubmissionStatus) => Promise<void> | void
  onAfterStatusRefresh?: () => Promise<void> | void
}

export function useQuotationSubmission(
  quotation: QuotationRecord | null,
  linkedTender: Tender | null,
  options: UseQuotationSubmissionOptions = {},
) {
  const { user, activeOrganization } = useAuth()
  const { isIntegrationMode, featureFlags } = useIntegrationMode()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const isEndpointEnabled =
    isIntegrationMode &&
    featureFlags.enableBackendApi &&
    featureFlags.enableBidSubmissionIntegration

  const quotationId = quotation?.id
  const canQuerySubmission =
    isEndpointEnabled &&
    Boolean(quotationId) &&
    Boolean(quotation?.isIntegrationRecord) &&
    Boolean(user) &&
    activeRole === 'supplier' &&
    Boolean(activeOrgId)

  const [submissionStatus, setSubmissionStatus] =
    useState<QuotationBidSubmissionStatus | null>(null)
  const [isLoading, setIsLoading] = useState(canQuerySubmission)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitNotice, setSubmitNotice] = useState<{
    type: 'success' | 'warning'
    message: string
  } | null>(null)

  const submitInFlightRef = useRef(false)

  useEffect(() => {
    const clear = () => {
      setSubmissionStatus(null)
      setLoadError(null)
      setIsSubmitting(false)
      setSubmitError(null)
      setSubmitNotice(null)
      submitInFlightRef.current = false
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

  const reload = useCallback(async (): Promise<QuotationBidSubmissionStatus | null> => {
    if (!canQuerySubmission || !quotationId) {
      setSubmissionStatus(null)
      setIsLoading(false)
      return null
    }

    setIsLoading(true)
    setLoadError(null)
    try {
      const result = await quotationAdapter.getSupplierQuotationSubmissionStatus(
        quotationId,
        { role: activeRole },
      )
      setSubmissionStatus(result)
      return result
    } catch (err) {
      setSubmissionStatus(null)
      setLoadError(
        extractAuthErrorMessage(
          err,
          'Unable to retrieve bid submission status.',
        ),
      )
      return null
    } finally {
      setIsLoading(false)
    }
  }, [activeRole, canQuerySubmission, quotationId])

  useEffect(() => {
    if (!canQuerySubmission || !quotationId) {
      return
    }

    const controller = new AbortController()
    let active = true

    quotationAdapter
      .getSupplierQuotationSubmissionStatus(
        quotationId,
        { role: activeRole },
        controller.signal,
      )
      .then((status) => {
        if (!active) return
        setSubmissionStatus(status)
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        setSubmissionStatus(null)
        setLoadError(
          extractAuthErrorMessage(
            err,
            'Unable to retrieve bid submission status.',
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
  }, [activeOrgId, activeRole, canQuerySubmission, quotationId])

  const eligibility = getQuotationBidSubmissionEligibility({
    featureEnabled: isEndpointEnabled,
    quotation,
    linkedTender,
    submissionStatus,
    isLoadingStatus: isLoading,
    activeRole,
    activeOrganizationId: activeOrgId,
  })

  const submitBid = useCallback(async (): Promise<QuotationBidSubmissionStatus | null> => {
    if (
      !canQuerySubmission ||
      !quotation ||
      !quotationId ||
      submitInFlightRef.current ||
      isSubmitting
    ) {
      return null
    }

    if (!eligibility.canSubmit) {
      setSubmitError(
        eligibility.reason ??
          'Quotation is not currently eligible for sealed bid submission.',
      )
      return null
    }

    const revisionToken = eligibility.effectiveUpdatedAt
    if (!revisionToken) {
      setSubmitError(
        'Exact server revision timestamp (quotation_updated_at) is required. Reload submission status before submitting.',
      )
      return null
    }

    submitInFlightRef.current = true
    setIsSubmitting(true)
    setSubmitError(null)
    setSubmitNotice(null)

    try {
      const result = await quotationAdapter.submitSupplierQuotationBid(
        quotationId,
        revisionToken,
        { role: activeRole },
      )
      setSubmissionStatus(result)

      if (result.submissionState === 'ACCEPTED') {
        setSubmitNotice({
          type: 'success',
          message:
            'Sealed bid accepted and anchored on Cardano Preprod.',
        })
        await options.onAccepted?.(result)
      } else {
        setSubmitNotice({
          type: 'warning',
          message: `Bid submission returned state "${result.submissionState}". Verify anchor progress or reconciliation state before taking further action.`,
        })
        await options.onAfterStatusRefresh?.()
      }

      return result
    } catch (err) {
      setSubmitError(
        extractAuthErrorMessage(
          err,
          'Unable to complete bid submission request.',
        ),
      )

      if (shouldRefreshSubmissionAfterError(err)) {
        await reload()
        await options.onAfterStatusRefresh?.()
      }
      return null
    } finally {
      submitInFlightRef.current = false
      setIsSubmitting(false)
    }
  }, [
    activeRole,
    canQuerySubmission,
    eligibility.canSubmit,
    eligibility.effectiveUpdatedAt,
    eligibility.reason,
    isSubmitting,
    options,
    quotation,
    quotationId,
    reload,
  ])

  return {
    isEndpointEnabled,
    canQuerySubmission,
    submissionStatus,
    eligibility,
    isLoading,
    loadError,
    isSubmitting,
    submitError,
    submitNotice,
    reload,
    submitBid,
  }
}
