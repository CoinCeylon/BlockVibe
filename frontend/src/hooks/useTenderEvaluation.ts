import { useCallback, useEffect, useRef, useState } from 'react'
import { evaluationAdapter } from '../services/adapters/evaluationAdapter'
import { tenderAdapter } from '../services/adapters/tenderAdapter'
import { authSession } from '../services/api/authSession'
import {
  finalizeDemoDocumentReviewsForTender,
  recordEvaluationAuditStep,
} from '../services/evaluationService'
import { getQuotationsByTenderId } from '../services/quotationService'
import { closeTenderForDemoEvaluation } from '../services/tenderService'
import type {
  BackendEvaluationStateSummary,
  TenderEvaluationResult,
} from '../types/evaluation'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import {
  mapBackendEvaluationToTenderResult,
  shouldRefreshEvaluationAfterError,
} from '../utils/backendEvaluation'
import { useAuth } from './useAuth'
import { useIntegrationMode } from './useIntegrationMode'

export interface UseTenderEvaluationOptions {
  expectedFrozenBidSet?: string | null
}

export function useTenderEvaluation(
  tenderId: string | undefined,
  reviewerIdentity: string,
  options: UseTenderEvaluationOptions = {},
) {
  const { user, activeOrganization } = useAuth()
  const { isIntegrationMode: integrationMode, featureFlags } =
    useIntegrationMode()

  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const isEvaluationEndpointEnabled =
    integrationMode &&
    featureFlags.enableBackendApi &&
    featureFlags.enableTenderEvaluationIntegration

  const canQueryBackendEvaluation =
    isEvaluationEndpointEnabled &&
    Boolean(tenderId) &&
    Boolean(user) &&
    activeRole === 'buyer' &&
    Boolean(activeOrgId)

  const expectedFrozenBidSet = options.expectedFrozenBidSet ?? null

  const [tenders, setTenders] = useState<Tender[]>([])
  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [evaluation, setEvaluation] = useState<TenderEvaluationResult | null>(
    null,
  )
  const [backendEvaluation, setBackendEvaluation] =
    useState<BackendEvaluationStateSummary | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingBackendEvaluation, setIsLoadingBackendEvaluation] = useState(
    canQueryBackendEvaluation,
  )
  const [backendStatusError, setBackendStatusError] = useState<string | null>(
    null,
  )
  const [isMutating, setIsMutating] = useState(false)
  const [evaluationNotice, setEvaluationNotice] = useState<{
    type: 'success' | 'warning'
    message: string
  } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const evaluateInFlightRef = useRef(false)

  useEffect(() => {
    const clearSessionState = () => {
      setBackendEvaluation(null)
      setBackendStatusError(null)
      setEvaluationNotice(null)
      setError(null)
      evaluateInFlightRef.current = false
    }

    const unsubSession = authSession.subscribeSessionCleared(clearSessionState)
    const unsubOrg = authSession.subscribeOrganizationChanged(clearSessionState)
    return () => {
      unsubSession()
      unsubOrg()
    }
  }, [])

  const reloadBackendEvaluation = useCallback(
    async (
      selectedTender?: Tender | null,
    ): Promise<BackendEvaluationStateSummary | null> => {
      if (!canQueryBackendEvaluation || !tenderId) {
        setBackendEvaluation(null)
        setIsLoadingBackendEvaluation(false)
        return null
      }

      setIsLoadingBackendEvaluation(true)
      setBackendStatusError(null)
      try {
        const summary = await evaluationAdapter.getBackendEvaluationStatus(
          tenderId,
          {
            role: activeRole,
            expectedFrozenBidSet,
          },
        )
        setBackendEvaluation(summary)
        if (summary) {
          const targetTender =
            selectedTender ?? tenders.find((t) => t.id === tenderId) ?? null
          setEvaluation(
            mapBackendEvaluationToTenderResult(
              summary,
              targetTender,
              reviewerIdentity,
            ),
          )
        }
        return summary
      } catch (err) {
        setBackendEvaluation(null)
        setBackendStatusError(
          extractAuthErrorMessage(
            err,
            'Unable to retrieve tender evaluation status.',
          ),
        )
        return null
      } finally {
        setIsLoadingBackendEvaluation(false)
      }
    },
    [
      activeRole,
      canQueryBackendEvaluation,
      expectedFrozenBidSet,
      reviewerIdentity,
      tenderId,
      tenders,
    ],
  )

  const refresh = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const tenderList = await tenderAdapter.getTenders()
      setTenders(tenderList)

      if (integrationMode) {
        setQuotations([])
        if (!canQueryBackendEvaluation || !tenderId) {
          setBackendEvaluation(null)
          setEvaluation(null)
          return
        }
        const matchedTender =
          tenderList.find((t) => t.id === tenderId) ?? null
        const summary = await evaluationAdapter.getBackendEvaluationStatus(
          tenderId,
          {
            role: activeRole,
            expectedFrozenBidSet:
              expectedFrozenBidSet ?? matchedTender?.frozenBidSet ?? null,
          },
        )
        setBackendEvaluation(summary)
        setBackendStatusError(null)
        setEvaluation(
          summary
            ? mapBackendEvaluationToTenderResult(
                summary,
                matchedTender,
                reviewerIdentity,
              )
            : null,
        )
        return
      }

      if (tenderId) {
        const [result, tenderQuotes] = await Promise.all([
          evaluationAdapter.getTenderEvaluation(tenderId, reviewerIdentity),
          getQuotationsByTenderId(tenderId),
        ])
        setBackendEvaluation(null)
        setEvaluation(result)
        setQuotations(tenderQuotes)
      } else {
        setBackendEvaluation(null)
        setEvaluation(null)
        setQuotations([])
      }
    } catch (err) {
      setError(
        extractAuthErrorMessage(err, 'Unable to load tender evaluation.'),
      )
    } finally {
      setIsLoading(false)
    }
  }, [
    activeRole,
    canQueryBackendEvaluation,
    expectedFrozenBidSet,
    integrationMode,
    reviewerIdentity,
    tenderId,
  ])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    tenderAdapter
      .getTenders()
      .then(async (tenderList) => {
        if (!active) return
        setTenders(tenderList)

        if (integrationMode) {
          setQuotations([])
          if (!canQueryBackendEvaluation || !tenderId) {
            setBackendEvaluation(null)
            setEvaluation(null)
            setIsLoadingBackendEvaluation(false)
            return
          }

          setIsLoadingBackendEvaluation(true)
          const matchedTender =
            tenderList.find((t) => t.id === tenderId) ?? null
          try {
            const summary = await evaluationAdapter.getBackendEvaluationStatus(
              tenderId,
              {
                role: activeRole,
                expectedFrozenBidSet:
                  expectedFrozenBidSet ?? matchedTender?.frozenBidSet ?? null,
              },
              controller.signal,
            )
            if (!active) return
            setBackendEvaluation(summary)
            setBackendStatusError(null)
            setEvaluation(
              summary
                ? mapBackendEvaluationToTenderResult(
                    summary,
                    matchedTender,
                    reviewerIdentity,
                  )
                : null,
            )
          } catch (statusErr) {
            if (!active || controller.signal.aborted) return
            setBackendEvaluation(null)
            setBackendStatusError(
              extractAuthErrorMessage(
                statusErr,
                'Unable to retrieve tender evaluation status.',
              ),
            )
          } finally {
            if (active) {
              setIsLoadingBackendEvaluation(false)
            }
          }
          return
        }

        if (tenderId) {
          const [result, tenderQuotes] = await Promise.all([
            evaluationAdapter.getTenderEvaluation(tenderId, reviewerIdentity),
            getQuotationsByTenderId(tenderId),
          ])
          if (active) {
            setBackendEvaluation(null)
            setEvaluation(result)
            setQuotations(tenderQuotes)
          }
        } else {
          setBackendEvaluation(null)
          setEvaluation(null)
          setQuotations([])
        }
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        setError(
          extractAuthErrorMessage(err, 'Unable to load tender evaluation.'),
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
  }, [
    activeOrgId,
    activeRole,
    canQueryBackendEvaluation,
    expectedFrozenBidSet,
    integrationMode,
    reviewerIdentity,
    tenderId,
  ])

  const runBackendEvaluation = useCallback(
    async (explicitFrozenBidSet?: string | null): Promise<boolean> => {
      if (
        !integrationMode ||
        !canQueryBackendEvaluation ||
        !tenderId ||
        evaluateInFlightRef.current ||
        isMutating
      ) {
        return false
      }

      const frozenBidSetToSend =
        (typeof explicitFrozenBidSet === 'string' &&
        explicitFrozenBidSet.trim().length > 0
          ? explicitFrozenBidSet.trim()
          : null) ??
        backendEvaluation?.frozenBidSet ??
        expectedFrozenBidSet

      if (!frozenBidSetToSend) {
        setError(
          'Tender closure must finalize frozen_bid_set before backend evaluation can run.',
        )
        return false
      }

      evaluateInFlightRef.current = true
      setError(null)
      setEvaluationNotice(null)
      setIsMutating(true)

      try {
        const summary = await evaluationAdapter.evaluateTenderOperation(
          tenderId,
          frozenBidSetToSend,
          { role: activeRole },
        )
        setBackendEvaluation(summary)
        const matchedTender = tenders.find((t) => t.id === tenderId) ?? null
        setEvaluation(
          mapBackendEvaluationToTenderResult(
            summary,
            matchedTender,
            reviewerIdentity,
          ),
        )

        if (summary.status === 'COMPLETED' && summary.hasEligibleWinner) {
          setEvaluationNotice({
            type: 'success',
            message:
              'Backend evaluation completed with an eligible Rank #1 winner (Midnight ZK verification remains separate and pending).',
          })
        } else if (
          summary.status === 'NO_ELIGIBLE_BID' ||
          summary.status === 'NO_BIDS'
        ) {
          setEvaluationNotice({
            type: 'warning',
            message: `Evaluation finished with status "${summary.status}". No eligible winner exists; contract award remains disabled.`,
          })
        } else {
          setEvaluationNotice({
            type: 'warning',
            message: `Evaluation returned status "${summary.status}". Refresh status to track completion without repeating POST /evaluate.`,
          })
        }
        return true
      } catch (err) {
        setError(
          extractAuthErrorMessage(err, 'Unable to run backend tender evaluation.'),
        )
        if (shouldRefreshEvaluationAfterError(err)) {
          await reloadBackendEvaluation()
        }
        return false
      } finally {
        evaluateInFlightRef.current = false
        setIsMutating(false)
      }
    },
    [
      activeRole,
      backendEvaluation,
      canQueryBackendEvaluation,
      expectedFrozenBidSet,
      integrationMode,
      isMutating,
      reloadBackendEvaluation,
      reviewerIdentity,
      tenderId,
      tenders,
    ],
  )

  const runEvaluationLog = useCallback(async () => {
    if (integrationMode || !tenderId) return
    setIsMutating(true)
    try {
      const next = await recordEvaluationAuditStep(tenderId, reviewerIdentity)
      setEvaluation(next)
    } finally {
      setIsMutating(false)
    }
  }, [integrationMode, tenderId, reviewerIdentity])

  const finalizeDemoReviews = useCallback(async () => {
    if (integrationMode || !tenderId) return
    setIsMutating(true)
    try {
      await finalizeDemoDocumentReviewsForTender(tenderId, reviewerIdentity)
      await refresh()
    } finally {
      setIsMutating(false)
    }
  }, [integrationMode, tenderId, reviewerIdentity, refresh])

  const simulateDeadlineClose = useCallback(async () => {
    if (integrationMode || !tenderId) return
    setIsMutating(true)
    try {
      await closeTenderForDemoEvaluation(tenderId)
      await refresh()
    } finally {
      setIsMutating(false)
    }
  }, [integrationMode, tenderId, refresh])

  return {
    tenders,
    quotations,
    evaluation,
    backendEvaluation,
    isEvaluationEndpointEnabled,
    isIntegrationEvaluationDisabled:
      integrationMode && !isEvaluationEndpointEnabled,
    isLoading,
    isLoadingBackendEvaluation,
    backendStatusError,
    evaluationNotice,
    isMutating,
    error,
    refresh,
    reloadBackendEvaluation,
    runBackendEvaluation,
    runEvaluationLog,
    finalizeDemoReviews,
    simulateDeadlineClose,
  }
}
