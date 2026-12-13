import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { evaluationAdapter } from '../services/adapters/evaluationAdapter'
import { midnightAdapter } from '../services/adapters/midnightAdapter'
import { authSession } from '../services/api/authSession'
import type { TenderEvaluationResult } from '../types/evaluation'
import type { Tender } from '../types/tender'
import type {
  BackendTenderVerificationStatus,
  TenderMidnightVerificationSummary,
} from '../types/verification'
import {
  formatTenderVerificationError,
  mapTriggerTenderVerificationRequest,
  shouldRefreshTenderVerificationAfterError,
} from '../utils/tenderVerification'
import { useAuth } from './useAuth'
import { useIntegrationMode } from './useIntegrationMode'

export interface UseTenderVerificationOptions {
  tender: Tender | null
  evaluation: TenderEvaluationResult | null
  expectedEvaluationId?: string | null
  expectedFrozenBidSet?: string | null
}

interface ScopedVerificationFetchState {
  scopeKey: string
  summary: TenderMidnightVerificationSummary | null
  error: string | null
}

export function useTenderVerification({
  tender,
  evaluation,
  expectedEvaluationId,
  expectedFrozenBidSet,
}: UseTenderVerificationOptions) {
  const { user, activeOrganization } = useAuth()
  const { isIntegrationMode: integrationMode, featureFlags } =
    useIntegrationMode()

  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null
  const tenderId = tender?.id

  const isVerificationEndpointEnabled =
    integrationMode &&
    featureFlags.enableBackendApi &&
    featureFlags.enableMidnightVerificationIntegration

  const canQueryVerification =
    isVerificationEndpointEnabled &&
    Boolean(tenderId) &&
    Boolean(user) &&
    activeRole === 'buyer' &&
    Boolean(activeOrgId)

  const resolvedExpectedEvalId =
    expectedEvaluationId ?? evaluation?.evaluationId ?? null
  const resolvedExpectedFrozenSet =
    expectedFrozenBidSet ??
    evaluation?.frozenBidSet ??
    tender?.frozenBidSet ??
    null

  const currentScopeKey =
    canQueryVerification && tenderId
      ? `${activeOrgId ?? ''}:${tenderId}:${resolvedExpectedEvalId ?? ''}:${resolvedExpectedFrozenSet ?? ''}`
      : null

  const [fetchState, setFetchState] =
    useState<ScopedVerificationFetchState | null>(null)
  const [demoStatusByTender, setDemoStatusByTender] = useState<
    Record<string, { status: BackendTenderVerificationStatus; ts: string }>
  >({})
  const [isReloading, setIsReloading] = useState(false)
  const [isMutating, setIsMutating] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [verificationNotice, setVerificationNotice] = useState<{
    type: 'success' | 'warning'
    message: string
  } | null>(null)

  const verifyInFlightRef = useRef<symbol | null>(null)
  const scopeRevisionRef = useRef(0)
  const readRevisionRef = useRef(0)
  const reloadTokenRef = useRef<symbol | null>(null)

  useEffect(() => {
    return () => {
      scopeRevisionRef.current += 1
      readRevisionRef.current += 1
    }
  }, [currentScopeKey])

  useEffect(() => {
    const clearSessionState = () => {
      scopeRevisionRef.current += 1
      readRevisionRef.current += 1
      reloadTokenRef.current = null
      verifyInFlightRef.current = null
      setFetchState(null)
      setIsReloading(false)
      setIsMutating(false)
      setActionError(null)
      setVerificationNotice(null)
    }

    const unsubSession = authSession.subscribeSessionCleared(clearSessionState)
    const unsubOrg = authSession.subscribeOrganizationChanged(clearSessionState)
    return () => {
      unsubSession()
      unsubOrg()
    }
  }, [])

  const reloadStatus = useCallback(async (): Promise<
    TenderMidnightVerificationSummary | null
  > => {
    if (!canQueryVerification || !tenderId || !currentScopeKey) {
      setFetchState(null)
      setIsReloading(false)
      return null
    }

    const scopeRevision = scopeRevisionRef.current
    const readRevision = ++readRevisionRef.current
    const reloadToken = Symbol('verification-status')
    reloadTokenRef.current = reloadToken
    const isCurrentRead = () =>
      scopeRevisionRef.current === scopeRevision &&
      readRevisionRef.current === readRevision &&
      authSession.getActiveOrganizationId() === activeOrgId

    setIsReloading(true)
    try {
      const next = await midnightAdapter.getTenderVerificationStatus(
        tenderId,
        {
          role: activeRole,
          expectedEvaluationId: resolvedExpectedEvalId,
          expectedFrozenBidSet: resolvedExpectedFrozenSet,
        },
      )
      if (!isCurrentRead()) return null
      setFetchState({
        scopeKey: currentScopeKey,
        summary: next,
        error: null,
      })
      return next
    } catch (err) {
      if (!isCurrentRead()) return null
      setFetchState({
        scopeKey: currentScopeKey,
        summary: null,
        error: formatTenderVerificationError(
          err,
          'Unable to retrieve tender Midnight verification status.',
        ),
      })
      return null
    } finally {
      if (reloadTokenRef.current === reloadToken) {
        reloadTokenRef.current = null
        setIsReloading(false)
      }
    }
  }, [
    activeOrgId,
    activeRole,
    canQueryVerification,
    currentScopeKey,
    resolvedExpectedEvalId,
    resolvedExpectedFrozenSet,
    tenderId,
  ])

  useEffect(() => {
    if (!currentScopeKey || !tenderId) {
      return
    }

    const controller = new AbortController()
    let active = true
    const scopeRevision = scopeRevisionRef.current
    const readRevision = ++readRevisionRef.current
    const isCurrentRead = () =>
      active &&
      scopeRevisionRef.current === scopeRevision &&
      readRevisionRef.current === readRevision &&
      authSession.getActiveOrganizationId() === activeOrgId

    midnightAdapter
      .getTenderVerificationStatus(
        tenderId,
        {
          role: activeRole,
          expectedEvaluationId: resolvedExpectedEvalId,
          expectedFrozenBidSet: resolvedExpectedFrozenSet,
        },
        controller.signal,
      )
      .then((next) => {
        if (!isCurrentRead()) return
        setFetchState({
          scopeKey: currentScopeKey,
          summary: next,
          error: null,
        })
      })
      .catch((err: unknown) => {
        if (!isCurrentRead() || controller.signal.aborted) return
        setFetchState({
          scopeKey: currentScopeKey,
          summary: null,
          error: formatTenderVerificationError(
            err,
            'Unable to retrieve tender Midnight verification status.',
          ),
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [
    activeOrgId,
    activeRole,
    currentScopeKey,
    resolvedExpectedEvalId,
    resolvedExpectedFrozenSet,
    tenderId,
  ])

  const triggerVerification = useCallback(
    async (explicit?: {
      expectedEvaluationId?: string | null
      expectedFrozenBidSet?: string | null
    }): Promise<boolean> => {
      if (
        !integrationMode ||
        !canQueryVerification ||
        !tenderId ||
        !currentScopeKey ||
        verifyInFlightRef.current ||
        isMutating ||
        isReloading
      ) {
        return false
      }

      const current = fetchState?.scopeKey === currentScopeKey
        ? fetchState.summary
        : null
      if (
        !current ||
        fetchState?.error ||
        current.tenderId !== tenderId ||
        !current.canVerify ||
        current.hasCommitmentMismatch ||
        !resolvedExpectedEvalId ||
        !resolvedExpectedFrozenSet ||
        current.evaluationId !== resolvedExpectedEvalId ||
        current.frozenBidSet !== resolvedExpectedFrozenSet ||
        (explicit?.expectedEvaluationId != null &&
          explicit.expectedEvaluationId !== resolvedExpectedEvalId) ||
        (explicit?.expectedFrozenBidSet != null &&
          explicit.expectedFrozenBidSet !== resolvedExpectedFrozenSet)
      ) {
        setActionError('Refresh evaluation and verification status. Matching backend evidence is required before proceeding.')
        return false
      }

      const requestToken = Symbol('verify')
      const scopeRevision = scopeRevisionRef.current
      const isCurrentRequest = () =>
        scopeRevisionRef.current === scopeRevision &&
        verifyInFlightRef.current === requestToken &&
        authSession.getActiveOrganizationId() === activeOrgId

      verifyInFlightRef.current = requestToken
      readRevisionRef.current += 1
      setActionError(null)
      setVerificationNotice(null)
      setIsMutating(true)

      try {
        const payload = mapTriggerTenderVerificationRequest({
          expectedEvaluationId: resolvedExpectedEvalId,
          expectedFrozenBidSet: resolvedExpectedFrozenSet,
        })
        if (!isCurrentRequest()) return false

        // Read authoritative evaluation evidence before any mutation.
        const latestEvaluation = await evaluationAdapter.getBackendEvaluationStatus(
          tenderId,
          {
            role: activeRole,
            expectedFrozenBidSet: payload.expected_frozen_bid_set,
          },
        )
        if (!isCurrentRequest()) return false
        if (
          latestEvaluation?.tenderId !== tenderId ||
          latestEvaluation.evaluationId !== payload.expected_evaluation_id ||
          latestEvaluation.frozenBidSet !== payload.expected_frozen_bid_set ||
          latestEvaluation.isSimulated ||
          !(
            (latestEvaluation.status === 'COMPLETED' &&
              latestEvaluation.hasEligibleWinner) ||
            latestEvaluation.status === 'NO_ELIGIBLE_BID'
          )
        ) {
          setFetchState({
            scopeKey: currentScopeKey,
            summary: null,
            error: 'Finalized evaluation evidence unavailable. Refresh status.',
          })
          setActionError('The backend evaluation is not finalized or no longer matches. Refresh before requesting Midnight verification.')
          return false
        }

        // GET is read-only. Only an explicit user action can issue the POST.
        const latest = await midnightAdapter.getTenderVerificationStatus(
          tenderId,
          {
            role: activeRole,
            expectedEvaluationId: payload.expected_evaluation_id,
            expectedFrozenBidSet: payload.expected_frozen_bid_set,
          },
        )
        if (!isCurrentRequest()) return false
        readRevisionRef.current += 1
        setFetchState({
          scopeKey: currentScopeKey,
          summary: latest,
          error: null,
        })
        if (
          latest?.tenderId !== tenderId ||
          !latest.canVerify ||
          latest.hasCommitmentMismatch ||
          latest.evaluationId !== payload.expected_evaluation_id ||
          latest.frozenBidSet !== payload.expected_frozen_bid_set ||
          latest.ruleCommitment !== latestEvaluation.ruleCommitment ||
          latest.bidCount !== latestEvaluation.results.length ||
          (latest.status !== 'NOT_STARTED' && latest.status !== 'GENERATED')
        ) {
          if (latest?.canVerify) {
            setFetchState({
              scopeKey: currentScopeKey,
              summary: null,
              error: 'Verification evidence does not match the evaluation. Refresh status.',
            })
          }
          setActionError(latest?.verificationBlockReason ?? 'Verification evidence changed. Refresh status before proceeding.')
          return false
        }

        // GENERATED resumes verification of the existing proof; never regenerate it.
        const next = await midnightAdapter.triggerTenderVerificationOperation(
          tenderId,
          payload.expected_evaluation_id,
          payload.expected_frozen_bid_set,
          { role: activeRole },
        )
        if (!isCurrentRequest()) return false
        readRevisionRef.current += 1
        if (
          next.tenderId !== tenderId ||
          next.evaluationId !== payload.expected_evaluation_id ||
          next.frozenBidSet !== payload.expected_frozen_bid_set ||
          next.ruleCommitment !== latestEvaluation.ruleCommitment ||
          next.bidCount !== latestEvaluation.results.length ||
          (next.isGenuineMidnightVerified &&
            (next.winnerQuotationId !== latestEvaluation.winnerQuotationId ||
              next.selectionStatus !== (latestEvaluation.status === 'COMPLETED'
                ? 'WINNER_SELECTED' : 'NO_ELIGIBLE_BID')))
        ) {
          setFetchState({
            scopeKey: currentScopeKey,
            summary: null,
            error: 'Verification response does not match the finalized evaluation. Backend review required.',
          })
          setActionError('Verification evidence mismatch. Do not repeat the POST.')
          return false
        }
        setFetchState({
          scopeKey: currentScopeKey,
          summary: next,
          error: null,
        })

        if (next.hasCommitmentMismatch) {
          setVerificationNotice({
            type: 'warning',
            message:
              next.commitmentMismatchReason ??
              'Commitment mismatch detected on verification response.',
          })
        } else if (next.status === 'VERIFIED') {
          setVerificationNotice({
            type: next.isGenuineMidnightVerified ? 'success' : 'warning',
            message: next.isGenuineMidnightVerified
              ? 'Backend reports verified Midnight proof evidence (VERIFIED). Contract award and escrow use separate DEMO-only authorization in this backend release.'
              : 'Verification returned VERIFIED without sufficient matching Midnight evidence. Backend review is required.',
          })
        } else if (next.status === 'GENERATED') {
          setVerificationNotice({
            type: 'warning',
            message:
              'Proof reached GENERATED only. Refresh status; an explicit resume may verify the existing proof. GENERATED is not VERIFIED.',
          })
        } else {
          setVerificationNotice({
            type: 'warning',
            message: `Verification returned status "${next.status}". Refresh GET /verification rather than repeating POST requests.`,
          })
        }
        return true
      } catch (err) {
        if (!isCurrentRequest()) return false
        readRevisionRef.current += 1
        setFetchState({
          scopeKey: currentScopeKey,
          summary: null,
          error: 'Refresh verification status before another action.',
        })
        setActionError(
          formatTenderVerificationError(
            err,
            'Unable to execute tender Midnight verification.',
          ),
        )
        if (shouldRefreshTenderVerificationAfterError(err)) {
          await reloadStatus()
        }
        return false
      } finally {
        if (verifyInFlightRef.current === requestToken) {
          verifyInFlightRef.current = null
          setIsMutating(false)
        }
      }
    },
    [
      activeOrgId,
      activeRole,
      canQueryVerification,
      currentScopeKey,
      fetchState,
      integrationMode,
      isMutating,
      isReloading,
      reloadStatus,
      resolvedExpectedEvalId,
      resolvedExpectedFrozenSet,
      tenderId,
    ],
  )

  const simulateDemoStep = useCallback(
    (nextStatus: BackendTenderVerificationStatus) => {
      if (integrationMode || !tender) return
      setActionError(null)
      setVerificationNotice(null)
      setDemoStatusByTender((prev) => ({
        ...prev,
        [tender.id]: {
          status: nextStatus,
          ts: new Date().toISOString(),
        },
      }))
    },
    [integrationMode, tender],
  )

  const integrationSummary =
    currentScopeKey && fetchState?.scopeKey === currentScopeKey
      ? fetchState.summary
      : null
  const statusError =
    currentScopeKey && fetchState?.scopeKey === currentScopeKey
      ? fetchState.error
      : null
  const isLoadingStatus = Boolean(
    currentScopeKey && (isReloading || fetchState?.scopeKey !== currentScopeKey),
  )

  const summary = useMemo<TenderMidnightVerificationSummary | null>(() => {
    if (integrationMode) {
      return integrationSummary
    }
    if (!tender) return null
    const demoState = demoStatusByTender[tender.id]
    return midnightAdapter.buildDemoTenderVerificationSummary({
      tender,
      evaluation,
      simulatedStatus: demoState?.status,
      timestamp: demoState?.ts,
    })
  }, [demoStatusByTender, evaluation, integrationMode, integrationSummary, tender])

  return {
    summary,
    isVerificationEndpointEnabled,
    isIntegrationVerificationDisabled:
      integrationMode && !isVerificationEndpointEnabled,
    isLoadingStatus,
    statusError,
    isMutating,
    actionError,
    verificationNotice,
    reloadStatus,
    triggerVerification,
    simulateDemoStep,
  }
}
