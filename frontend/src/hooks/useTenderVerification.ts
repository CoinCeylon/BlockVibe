import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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

  const verifyInFlightRef = useRef(false)

  useEffect(() => {
    const clearSessionState = () => {
      setFetchState(null)
      setIsReloading(false)
      setActionError(null)
      setVerificationNotice(null)
      verifyInFlightRef.current = false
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
      setFetchState({
        scopeKey: currentScopeKey,
        summary: next,
        error: null,
      })
      return next
    } catch (err) {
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
      setIsReloading(false)
    }
  }, [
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
        if (!active) return
        setFetchState({
          scopeKey: currentScopeKey,
          summary: next,
          error: null,
        })
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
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
        isMutating
      ) {
        return false
      }

      const evalIdToSend =
        explicit?.expectedEvaluationId ?? resolvedExpectedEvalId
      const frozenSetToSend =
        explicit?.expectedFrozenBidSet ?? resolvedExpectedFrozenSet

      if (!evalIdToSend || !frozenSetToSend) {
        setActionError(
          'Completed evaluation_id and frozen_bid_set commitment are required before triggering Midnight verification.',
        )
        return false
      }

      verifyInFlightRef.current = true
      setActionError(null)
      setVerificationNotice(null)
      setIsMutating(true)

      try {
        const next = await midnightAdapter.triggerTenderVerificationOperation(
          tenderId,
          evalIdToSend,
          frozenSetToSend,
          { role: activeRole },
        )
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
              ? 'Genuine Midnight verification completed (VERIFIED). Contract award & escrow remain disabled until award APIs are confirmed.'
              : 'Verification returned VERIFIED with DEMO authorization source only (not genuine Midnight ZK proof).',
          })
        } else if (next.status === 'GENERATED') {
          setVerificationNotice({
            type: 'warning',
            message:
              'Proof reached GENERATED state only. Refresh status to await Midnight network VERIFIED confirmation—GENERATED is not VERIFIED.',
          })
        } else {
          setVerificationNotice({
            type: 'warning',
            message: `Verification returned status "${next.status}". Refresh GET /verification rather than repeating POST requests.`,
          })
        }
        return true
      } catch (err) {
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
        verifyInFlightRef.current = false
        setIsMutating(false)
      }
    },
    [
      activeRole,
      canQueryVerification,
      currentScopeKey,
      integrationMode,
      isMutating,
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
