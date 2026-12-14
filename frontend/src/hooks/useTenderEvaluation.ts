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

  const evaluateInFlightRef = useRef<symbol | null>(null)
  const scopeRevisionRef = useRef(0)

  useEffect(() => {
    return () => {
      scopeRevisionRef.current += 1
    }
  }, [activeOrgId, activeRole, integrationMode, tenderId])

  useEffect(() => {
    const clearSessionState = () => {
      scopeRevisionRef.current += 1
      setBackendEvaluation(null)
      setEvaluation(null)
      setBackendStatusError(null)
      setEvaluationNotice(null)
      setError(null)
      setIsMutating(false)
      evaluateInFlightRef.current = null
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
        setEvaluation(null)
        setIsLoadingBackendEvaluation(false)
        return null
      }

      const scopeRevision = scopeRevisionRef.current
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
        if (scopeRevisionRef.current !== scopeRevision) return null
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
        } else {
          setEvaluation(null)
        }
        return summary
      } catch (err) {
        if (scopeRevisionRef.current !== scopeRevision) return null
        setBackendEvaluation(null)
        setEvaluation(null)
        setBackendStatusError(
          extractAuthErrorMessage(
            err,
            'Unable to retrieve tender evaluation status.',
          ),
        )
        return null
      } finally {
        if (scopeRevisionRef.current === scopeRevision) {
          setIsLoadingBackendEvaluation(false)
        }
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
    const scopeRevision = scopeRevisionRef.current
    setIsLoading(true)
    setError(null)
    try {
      const tenderList = await tenderAdapter.getTenders()
      if (scopeRevisionRef.current !== scopeRevision) return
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
        if (scopeRevisionRef.current !== scopeRevision) return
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
        if (scopeRevisionRef.current !== scopeRevision) return
        setBackendEvaluation(null)
        setEvaluation(result)
        setQuotations(tenderQuotes)
      } else {
        setBackendEvaluation(null)
        setEvaluation(null)
        setQuotations([])
      }
    } catch (err) {
      if (scopeRevisionRef.current !== scopeRevision) return
      const message = extractAuthErrorMessage(err, 'Unable to load tender evaluation.')
      if (integrationMode) {
        setBackendEvaluation(null)
        setEvaluation(null)
        setBackendStatusError(message)
      }
      setError(message)
    } finally {
      if (scopeRevisionRef.current === scopeRevision) {
        setIsLoading(false)
      }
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
    const scopeRevision = scopeRevisionRef.current
    let active = true
    const isCurrent = () => active && scopeRevisionRef.current === scopeRevision

    tenderAdapter
      .getTenders()
      .then(async (tenderList) => {
        if (!isCurrent()) return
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
            if (!isCurrent()) return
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
            if (!isCurrent() || controller.signal.aborted) return
            setBackendEvaluation(null)
            setEvaluation(null)
            setBackendStatusError(
              extractAuthErrorMessage(
                statusErr,
                'Unable to retrieve tender evaluation status.',
              ),
            )
          } finally {
            if (isCurrent()) {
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
          if (isCurrent()) {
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
        if (!isCurrent() || controller.signal.aborted) return
        const message = extractAuthErrorMessage(err, 'Unable to load tender evaluation.')
        if (integrationMode) {
          setBackendEvaluation(null)
          setEvaluation(null)
          setBackendStatusError(message)
          setIsLoadingBackendEvaluation(false)
        }
        setError(message)
      })
      .finally(() => {
        if (isCurrent()) {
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
        isMutating ||
        isLoadingBackendEvaluation ||
        backendStatusError
      ) {
        return false
      }

      const frozenBidSetToSend = backendEvaluation?.frozenBidSet ?? null
      if (
        !backendEvaluation ||
        backendEvaluation.tenderId !== tenderId ||
        backendEvaluation.status !== 'NOT_STARTED' ||
        !backendEvaluation.canEvaluate ||
        !frozenBidSetToSend ||
        !/^[0-9a-f]{64}$/.test(frozenBidSetToSend) ||
        (explicitFrozenBidSet != null && explicitFrozenBidSet !== frozenBidSetToSend) ||
        (expectedFrozenBidSet != null && expectedFrozenBidSet !== frozenBidSetToSend)
      ) {
        setError('Refresh evaluation and closure status. A matching backend frozen bid-set and NOT_STARTED state are required.')
        return false
      }

      const requestToken = Symbol('evaluate')
      const scopeRevision = scopeRevisionRef.current
      const isCurrentRequest = () =>
        scopeRevisionRef.current === scopeRevision &&
        evaluateInFlightRef.current === requestToken &&
        authSession.getActiveOrganizationId() === activeOrgId

      evaluateInFlightRef.current = requestToken
      setError(null)
      setEvaluationNotice(null)
      setIsMutating(true)

      try {
        if (!isCurrentRequest()) return false

        // GET only: ensure the committed bid-set has actually been closed.
        const closure = await tenderAdapter.getTenderClosureStatus(tenderId, {
          role: activeRole,
        })
        if (!isCurrentRequest()) return false
        if (
          closure?.tenderId !== tenderId ||
          closure.closureState !== 'CLOSED' ||
          closure.frozenBidSet !== frozenBidSetToSend
        ) {
          setBackendEvaluation(null)
          setEvaluation(null)
          setError('Tender closure must report CLOSED with the matching frozen bid-set. Refresh status before proceeding.')
          return false
        }

        // Recheck the stored evaluation record before the explicit POST.
        const latest = await evaluationAdapter.getBackendEvaluationStatus(
          tenderId,
          { role: activeRole, expectedFrozenBidSet: frozenBidSetToSend },
        )
        if (!isCurrentRequest()) return false
        setBackendEvaluation(latest)
        const matchedTender = tenders.find((t) => t.id === tenderId) ?? null
        setEvaluation(latest ? mapBackendEvaluationToTenderResult(latest, matchedTender, reviewerIdentity) : null)
        if (
          latest?.tenderId !== tenderId ||
          latest.status !== 'NOT_STARTED' ||
          !latest.canEvaluate ||
          latest.frozenBidSet !== frozenBidSetToSend
        ) {
          setError(latest?.evaluationBlockReason ?? 'Evaluation status changed. Refresh before proceeding.')
          return false
        }

        const summary = await evaluationAdapter.evaluateTenderOperation(
          tenderId,
          frozenBidSetToSend,
          { role: activeRole },
        )
        if (!isCurrentRequest()) return false
        if (summary.tenderId !== tenderId || summary.frozenBidSet !== frozenBidSetToSend) {
          setBackendEvaluation(null)
          setEvaluation(null)
          setError('Evaluation response does not match the selected tender and frozen bid-set. Refresh status.')
          return false
        }
        setBackendEvaluation(summary)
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
        if (!isCurrentRequest()) return false
        setBackendEvaluation(null)
        setEvaluation(null)
        setError(
          extractAuthErrorMessage(err, 'Unable to run backend tender evaluation.'),
        )
        if (shouldRefreshEvaluationAfterError(err)) {
          await reloadBackendEvaluation()
        }
        return false
      } finally {
        if (evaluateInFlightRef.current === requestToken) {
          evaluateInFlightRef.current = null
          setIsMutating(false)
        }
      }
    },
    [
      activeOrgId,
      activeRole,
      backendEvaluation,
      backendStatusError,
      canQueryBackendEvaluation,
      expectedFrozenBidSet,
      integrationMode,
      isLoadingBackendEvaluation,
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
