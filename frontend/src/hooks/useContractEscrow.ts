import { useCallback, useEffect, useRef, useState } from 'react'
import {
  escrowAdapter,
  type EscrowOperationKind,
} from '../services/adapters/escrowAdapter'
import { authSession } from '../services/api/authSession'
import type { ContractEscrowSummary } from '../types/escrow'
import {
  formatEscrowIntegrationError,
  shouldRefreshEscrowAfterError,
} from '../utils/contractEscrow'
import { useAuth } from './useAuth'
import { useIntegrationMode } from './useIntegrationMode'

export interface UseContractEscrowOptions {
  contractId?: string | null
  tenderId?: string | null
  contractValueMinor?: number | null
}

interface ScopedEscrowFetchState {
  scopeKey: string
  summary: ContractEscrowSummary | null
  error: string | null
}

export function useContractEscrow(options: UseContractEscrowOptions = {}) {
  const { user, activeOrganization } = useAuth()
  const { isIntegrationMode: integrationMode, featureFlags } =
    useIntegrationMode()

  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null
  const contractId = options.contractId?.trim() || null

  const isEscrowEndpointEnabled =
    integrationMode &&
    featureFlags.enableBackendApi &&
    featureFlags.enableEscrowIntegration

  const canQueryEscrow =
    isEscrowEndpointEnabled &&
    Boolean(contractId) &&
    Boolean(user) &&
    Boolean(activeOrgId)

  const currentScopeKey =
    canQueryEscrow && contractId
      ? `${activeOrgId ?? ''}:${contractId}`
      : null

  const [fetchState, setFetchState] = useState<ScopedEscrowFetchState | null>(
    null,
  )
  const [isReloading, setIsReloading] = useState(false)
  const [isMutating, setIsMutating] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [escrowNotice, setEscrowNotice] = useState<{
    type: 'success' | 'warning'
    message: string
  } | null>(null)

  const actionInFlightRef = useRef(false)

  useEffect(() => {
    const clearSessionState = () => {
      setFetchState(null)
      setIsReloading(false)
      setActionError(null)
      setEscrowNotice(null)
      actionInFlightRef.current = false
    }

    const unsubSession = authSession.subscribeSessionCleared(clearSessionState)
    const unsubOrg = authSession.subscribeOrganizationChanged(clearSessionState)
    return () => {
      unsubSession()
      unsubOrg()
    }
  }, [])

  const reloadEscrowStatus = useCallback(async (): Promise<
    ContractEscrowSummary | null
  > => {
    if (!canQueryEscrow || !contractId || !currentScopeKey) {
      setFetchState(null)
      setIsReloading(false)
      return null
    }

    setIsReloading(true)
    try {
      const next = await escrowAdapter.getContractEscrowStatus(contractId, {
        role: activeRole,
        activeOrgId,
      })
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
        error: formatEscrowIntegrationError(
          err,
          'Unable to retrieve Cardano escrow status.',
        ),
      })
      return null
    } finally {
      setIsReloading(false)
    }
  }, [activeOrgId, activeRole, canQueryEscrow, contractId, currentScopeKey])

  useEffect(() => {
    if (!currentScopeKey || !contractId) {
      return
    }

    const controller = new AbortController()
    let active = true

    escrowAdapter
      .getContractEscrowStatus(
        contractId,
        { role: activeRole, activeOrgId },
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
          error: formatEscrowIntegrationError(
            err,
            'Unable to retrieve Cardano escrow status.',
          ),
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [activeOrgId, activeRole, contractId, currentScopeKey])

  const executeEscrowAction = useCallback(
    async (
      operation: EscrowOperationKind,
      acknowledged: boolean,
    ): Promise<boolean> => {
      const currentSummary =
        fetchState?.scopeKey === currentScopeKey ? fetchState.summary : null

      if (
        !integrationMode ||
        !canQueryEscrow ||
        !contractId ||
        !currentScopeKey ||
        actionInFlightRef.current ||
        isMutating ||
        isReloading
      ) {
        return false
      }

      if (
        currentSummary &&
        (currentSummary.status === 'PENDING' ||
          currentSummary.operationState === 'PENDING' ||
          currentSummary.isReconciliationRequired ||
          currentSummary.isSpentUnverified ||
          currentSummary.status === 'RELEASED' ||
          currentSummary.status === 'REFUNDED')
      ) {
        setActionError(
          'Escrow action blocked: refresh GET status or respect completed/reconciliation state before acting.',
        )
        return false
      }

      if (acknowledged !== true) {
        setActionError(
          'Explicit buyer acknowledgement is required before submitting an escrow transaction.',
        )
        return false
      }

      actionInFlightRef.current = true
      setActionError(null)
      setEscrowNotice(null)
      setIsMutating(true)

      try {
        const next = await escrowAdapter.executeEscrowOperation(
          contractId,
          operation,
          acknowledged,
          { role: activeRole, activeOrgId },
        )
        setFetchState({
          scopeKey: currentScopeKey,
          summary: next,
          error: null,
        })

        if (next.isSettlementSuccess) {
          setEscrowNotice({
            type: 'success',
            message: `Verified settlement completed (${next.status}). Transaction ${next.activeTxId ?? 'recorded'} on ${next.network}.`,
          })
        } else if (next.isSpentUnverified) {
          setEscrowNotice({
            type: 'warning',
            message:
              'Escrow script UTxO reported SPENT_UNVERIFIED. Settlement cannot be marked successful until reconciled.',
          })
        } else if (next.isReconciliationRequired) {
          setEscrowNotice({
            type: 'warning',
            message:
              'Escrow operation entered RECONCILIATION_REQUIRED. Refresh GET status rather than repeating POST requests.',
          })
        } else if (
          (next.status === 'RELEASED' || next.status === 'REFUNDED') &&
          !next.isSettlementSuccess
        ) {
          setEscrowNotice({
            type: 'warning',
            message: `Escrow status reported "${next.status}" without verified backend settlement evidence and minimum ${next.minimumConfirmationsRequired} confirmations (reported: ${next.confirmations ?? 0}). Refresh GET status to confirm.`,
          })
        } else if (next.status === 'LOCKED' && next.operationState === 'COMPLETED') {
          setEscrowNotice({
            type: 'success',
            message: `Escrow deposit (${next.amountAdaDisplay}) locked on Cardano ${next.network}.`,
          })
        } else {
          setEscrowNotice({
            type: 'warning',
            message: `Escrow operation returned status "${next.status}" (${next.operationState}). Refresh GET status rather than repeating POST requests.`,
          })
        }
        return true
      } catch (err) {
        setActionError(
          formatEscrowIntegrationError(
            err,
            `Unable to execute escrow ${operation} transaction.`,
          ),
        )
        if (shouldRefreshEscrowAfterError(err)) {
          await reloadEscrowStatus()
        }
        return false
      } finally {
        actionInFlightRef.current = false
        setIsMutating(false)
      }
    },
    [
      activeOrgId,
      activeRole,
      canQueryEscrow,
      contractId,
      currentScopeKey,
      fetchState,
      integrationMode,
      isMutating,
      isReloading,
      reloadEscrowStatus,
    ],
  )

  const summary: ContractEscrowSummary | null =
    integrationMode
      ? currentScopeKey && fetchState?.scopeKey === currentScopeKey
        ? fetchState.summary
        : null
      : contractId
        ? escrowAdapter.buildDemoContractEscrowSummary({
            contractId,
            tenderId: options.tenderId,
            contractValueMinor: options.contractValueMinor,
          })
        : null

  const statusError =
    integrationMode && currentScopeKey && fetchState?.scopeKey === currentScopeKey
      ? fetchState.error
      : null
  const isLoadingStatus = Boolean(
    integrationMode &&
      currentScopeKey &&
      (isReloading || fetchState?.scopeKey !== currentScopeKey),
  )

  return {
    summary,
    isEscrowEndpointEnabled,
    isIntegrationEscrowDisabled: integrationMode && !isEscrowEndpointEnabled,
    isLoadingStatus,
    statusError,
    isMutating,
    actionError,
    escrowNotice,
    reloadEscrowStatus,
    executeEscrowAction,
  }
}
