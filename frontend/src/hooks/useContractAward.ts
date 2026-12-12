import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { contractAdapter } from '../services/adapters/contractAdapter'
import { authSession } from '../services/api/authSession'
import { evaluationAdapter } from '../services/adapters/evaluationAdapter'
import type {
  AwardedContractRecord,
  BackendContractSummary,
  ContractAwardReadiness,
} from '../types/contract'
import type { BackendEvaluationStateSummary } from '../types/evaluation'
import type { TenderMidnightVerificationSummary } from '../types/verification'
import {
  evaluateContractAwardReadiness,
  formatContractAwardError,
  shouldRefreshContractAfterError,
} from '../utils/contractAward'
import { useAuth } from './useAuth'
import { useIntegrationMode } from './useIntegrationMode'

export interface UseContractAwardOptions {
  tenderId?: string
  evaluation?: BackendEvaluationStateSummary | null
  verification?: TenderMidnightVerificationSummary | null
}

interface ScopedContractFetchState {
  scopeKey: string
  contract: BackendContractSummary | null
  error: string | null
}

export function useContractAward(options: UseContractAwardOptions = {}) {
  const { user, activeOrganization } = useAuth()
  const { isIntegrationMode: integrationMode, featureFlags } =
    useIntegrationMode()

  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null
  const tenderId = options.tenderId

  const isAwardEndpointEnabled =
    integrationMode &&
    featureFlags.enableBackendApi &&
    featureFlags.enableContractAwardIntegration

  const canQueryTenderContract =
    isAwardEndpointEnabled &&
    Boolean(tenderId) &&
    Boolean(user) &&
    Boolean(activeOrgId)

  const currentScopeKey =
    canQueryTenderContract && tenderId
      ? `${activeOrgId ?? ''}:${tenderId}`
      : null

  const [fetchState, setFetchState] =
    useState<ScopedContractFetchState | null>(null)
  const [isReloadingContract, setIsReloadingContract] = useState(false)
  const [isAwarding, setIsAwarding] = useState(false)
  const [awardError, setAwardError] = useState<string | null>(null)
  const [awardNotice, setAwardNotice] = useState<{
    type: 'success' | 'warning'
    message: string
  } | null>(null)
  const [awardedContract, setAwardedContract] =
    useState<AwardedContractRecord | null>(null)

  const awardInFlightRef = useRef(false)

  useEffect(() => {
    const clearSessionState = () => {
      setFetchState(null)
      setIsReloadingContract(false)
      setAwardError(null)
      setAwardNotice(null)
      setAwardedContract(null)
      awardInFlightRef.current = false
    }

    const unsubSession = authSession.subscribeSessionCleared(clearSessionState)
    const unsubOrg = authSession.subscribeOrganizationChanged(clearSessionState)
    return () => {
      unsubSession()
      unsubOrg()
    }
  }, [])

  const reloadTenderContract = useCallback(async (): Promise<
    BackendContractSummary | null
  > => {
    if (!canQueryTenderContract || !tenderId || !currentScopeKey) {
      setFetchState(null)
      setIsReloadingContract(false)
      return null
    }

    setIsReloadingContract(true)
    try {
      const contract = await contractAdapter.getTenderContractStatus(tenderId, {
        role: activeRole,
        activeOrgId,
      })
      setFetchState({
        scopeKey: currentScopeKey,
        contract,
        error: null,
      })
      return contract
    } catch (err) {
      setFetchState({
        scopeKey: currentScopeKey,
        contract: null,
        error: formatContractAwardError(
          err,
          'Unable to retrieve tender contract record.',
        ),
      })
      return null
    } finally {
      setIsReloadingContract(false)
    }
  }, [activeOrgId, activeRole, canQueryTenderContract, currentScopeKey, tenderId])

  useEffect(() => {
    if (!currentScopeKey || !tenderId) {
      return
    }

    const controller = new AbortController()
    let active = true

    contractAdapter
      .getTenderContractStatus(
        tenderId,
        { role: activeRole, activeOrgId },
        controller.signal,
      )
      .then((contract) => {
        if (!active) return
        setFetchState({
          scopeKey: currentScopeKey,
          contract,
          error: null,
        })
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        setFetchState({
          scopeKey: currentScopeKey,
          contract: null,
          error: formatContractAwardError(
            err,
            'Unable to retrieve tender contract record.',
          ),
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [activeOrgId, activeRole, currentScopeKey, tenderId])

  const backendContract =
    currentScopeKey && fetchState?.scopeKey === currentScopeKey
      ? fetchState.contract
      : null
  const contractStatusError =
    currentScopeKey && fetchState?.scopeKey === currentScopeKey
      ? fetchState.error
      : null
  const isLoadingContract = Boolean(
    currentScopeKey &&
      (isReloadingContract || fetchState?.scopeKey !== currentScopeKey),
  )

  const awardReadiness = useMemo<ContractAwardReadiness>(() => {
    return evaluateContractAwardReadiness({
      isEndpointEnabled: isAwardEndpointEnabled,
      activeRole,
      evaluation: options.evaluation ?? null,
      verification: options.verification ?? null,
      existingContract: backendContract,
      isLoading: isLoadingContract,
    })
  }, [
    activeRole,
    backendContract,
    isAwardEndpointEnabled,
    isLoadingContract,
    options.evaluation,
    options.verification,
  ])

  const confirmBackendAward = useCallback(
    async (terms?: string | null): Promise<BackendContractSummary | null> => {
      if (
        !integrationMode ||
        !isAwardEndpointEnabled ||
        !tenderId ||
        !currentScopeKey ||
        awardInFlightRef.current ||
        isAwarding
      ) {
        return null
      }

      if (
        !awardReadiness.canAward ||
        !awardReadiness.expectedEvaluationId ||
        !awardReadiness.expectedWinnerQuotationId
      ) {
        setAwardError(
          awardReadiness.blockReason ??
            'Contract award prerequisites are not satisfied.',
        )
        return null
      }

      awardInFlightRef.current = true
      setAwardError(null)
      setAwardNotice(null)
      setIsAwarding(true)

      try {
        const created = await contractAdapter.awardTenderOperation(tenderId, {
          expectedEvaluationId: awardReadiness.expectedEvaluationId,
          expectedWinnerQuotationId: awardReadiness.expectedWinnerQuotationId,
          terms,
          role: activeRole,
          activeOrgId,
        })
        setFetchState({
          scopeKey: currentScopeKey,
          contract: created,
          error: null,
        })
        setAwardNotice({
          type: created.isDemoAuthorized ? 'warning' : 'success',
          message: created.isDemoAuthorized
            ? `Contract ${created.reference} recorded under backend DEMO authorization (not genuine Midnight proof).`
            : `Contract ${created.reference} awarded deterministically (${created.status}).`,
        })
        return created
      } catch (err) {
        setAwardError(
          formatContractAwardError(err, 'Unable to confirm contract award.'),
        )
        if (shouldRefreshContractAfterError(err)) {
          await reloadTenderContract()
        }
        return null
      } finally {
        awardInFlightRef.current = false
        setIsAwarding(false)
      }
    },
    [
      activeOrgId,
      activeRole,
      awardReadiness,
      currentScopeKey,
      integrationMode,
      isAwardEndpointEnabled,
      isAwarding,
      reloadTenderContract,
      tenderId,
    ],
  )

  const confirmAward = useCallback(
    async (
      demoTenderId: string,
      quotationId: string,
      buyerName: string,
    ): Promise<AwardedContractRecord> => {
      if (awardInFlightRef.current || isAwarding) {
        throw new Error('Award request already in progress.')
      }

      awardInFlightRef.current = true
      setIsAwarding(true)
      setAwardError(null)
      try {
        const contract = await evaluationAdapter.awardTender({
          tenderId: demoTenderId,
          quotationId,
          buyerName,
        })
        setAwardedContract(contract)
        return contract
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to confirm award.'
        setAwardError(msg)
        throw err
      } finally {
        awardInFlightRef.current = false
        setIsAwarding(false)
      }
    },
    [isAwarding],
  )

  return {
    isAwardEndpointEnabled,
    isLoadingContract,
    contractStatusError,
    backendContract,
    awardReadiness,
    isAwarding,
    awardError,
    awardNotice,
    awardedContract,
    reloadTenderContract,
    confirmBackendAward,
    confirmAward,
  }
}
