import { useCallback, useEffect, useRef, useState } from 'react'
import { tenderAdapter } from '../services/adapters/tenderAdapter'
import { authSession } from '../services/api/authSession'
import {
  executeDemoTenderClosure,
  resetDemoTenderClosureState,
} from '../services/tenderService'
import type { QuotationRecord } from '../types/quotation'
import type {
  Tender,
  TenderClosureStatus,
  TenderPublicationStatus,
} from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import {
  evaluateTenderClosureSummary,
  shouldRefreshClosureAfterError,
} from '../utils/tenderClosure'
import { useAuth } from './useAuth'
import { useIntegrationMode } from './useIntegrationMode'

export function useTenderClosure(
  tender: Tender | null | undefined,
  options: {
    quotations?: QuotationRecord[]
    publicationStatus?: TenderPublicationStatus | null
    onClosureChanged?: () => Promise<void> | void
  } = {},
) {
  const { user, activeOrganization } = useAuth()
  const { isIntegrationMode, featureFlags } = useIntegrationMode()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const isEndpointEnabled =
    isIntegrationMode &&
    featureFlags.enableBackendApi &&
    featureFlags.enableTenderClosureIntegration

  const tenderId = tender?.id
  const canQueryClosure =
    isEndpointEnabled &&
    Boolean(tenderId) &&
    Boolean(user) &&
    activeRole === 'buyer' &&
    Boolean(activeOrgId)

  const [closureStatus, setClosureStatus] =
    useState<TenderClosureStatus | null>(null)
  const [isLoadingStatus, setIsLoadingStatus] = useState(canQueryClosure)
  const [statusError, setStatusError] = useState<string | null>(null)

  const [isProcessing, setIsProcessing] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [closeNotice, setCloseNotice] = useState<{
    type: 'success' | 'warning'
    message: string
  } | null>(null)

  const closeInFlightRef = useRef(false)

  useEffect(() => {
    const clear = () => {
      setClosureStatus(null)
      setStatusError(null)
      setIsProcessing(false)
      setActionError(null)
      setCloseNotice(null)
      closeInFlightRef.current = false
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

  const reloadStatus = useCallback(async (): Promise<TenderClosureStatus | null> => {
    if (!canQueryClosure || !tenderId) {
      setClosureStatus(null)
      setIsLoadingStatus(false)
      return null
    }

    setIsLoadingStatus(true)
    setStatusError(null)
    try {
      const result = await tenderAdapter.getTenderClosureStatus(tenderId, {
        role: activeRole,
      })
      setClosureStatus(result)
      return result
    } catch (err) {
      setClosureStatus(null)
      setStatusError(
        extractAuthErrorMessage(err, 'Unable to retrieve tender closure status.'),
      )
      return null
    } finally {
      setIsLoadingStatus(false)
    }
  }, [activeRole, canQueryClosure, tenderId])

  useEffect(() => {
    if (!canQueryClosure || !tenderId) {
      return
    }

    const controller = new AbortController()
    let active = true

    tenderAdapter
      .getTenderClosureStatus(tenderId, { role: activeRole }, controller.signal)
      .then((status) => {
        if (!active) return
        setClosureStatus(status)
        setStatusError(null)
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        setClosureStatus(null)
        setStatusError(
          extractAuthErrorMessage(
            err,
            'Unable to retrieve tender closure status.',
          ),
        )
      })
      .finally(() => {
        if (active) {
          setIsLoadingStatus(false)
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [activeOrgId, activeRole, canQueryClosure, tenderId])

  const summary = evaluateTenderClosureSummary({
    tender,
    quotations: options.quotations,
    publicationStatus: options.publicationStatus,
    closureStatus,
    closureFlagEnabled: isEndpointEnabled,
    isLoadingStatus,
    isIntegrationMode,
    isProcessing,
    activeRole,
    activeOrganizationId: activeOrgId,
  })

  const closeTender = useCallback(
    async (
      simulateOutcome:
        | 'CLOSED'
        | 'RECONCILIATION_REQUIRED'
        | 'INCONSISTENT' = 'CLOSED',
    ): Promise<boolean> => {
      if (!tender || !tenderId || closeInFlightRef.current || isProcessing) {
        return false
      }

      if (!summary?.canClose) {
        setActionError(
          summary?.closureBlockReason ??
            'Tender is not eligible for closure in its current state.',
        )
        return false
      }

      closeInFlightRef.current = true
      setActionError(null)
      setCloseNotice(null)
      setIsProcessing(true)

      try {
        if (!isIntegrationMode) {
          await executeDemoTenderClosure(tenderId, { simulateOutcome })
          await options.onClosureChanged?.()
          return true
        }

        if (!canQueryClosure) {
          return false
        }

        const expectedRuleVersion =
          closureStatus?.ruleVersion ?? tender.ruleVersion
        if (!expectedRuleVersion || expectedRuleVersion < 1) {
          setActionError(
            'Latest backend rule_version is required before closing.',
          )
          return false
        }

        const result = await tenderAdapter.closeTenderOperation(
          tenderId,
          expectedRuleVersion,
          { role: activeRole },
        )
        setClosureStatus(result)

        if (result.closureState === 'CLOSED') {
          setCloseNotice({
            type: 'success',
            message:
              'Tender closed and frozen bid-set commitment anchored cleanly.',
          })
          await options.onClosureChanged?.()
        } else if (result.closureState === 'NO_BIDS') {
          setCloseNotice({
            type: 'warning',
            message:
              'Tender reached terminal NO_BIDS state (0 accepted bids). No winner evaluation, award, or escrow applies.',
          })
          await options.onClosureChanged?.()
        } else {
          setCloseNotice({
            type: 'warning',
            message: `Closure returned state "${result.closureState}". Refresh status or verify reconciliation state before proceeding.`,
          })
        }
        return true
      } catch (err) {
        setActionError(
          extractAuthErrorMessage(err, 'Unable to execute tender closure.'),
        )
        if (isIntegrationMode && shouldRefreshClosureAfterError(err)) {
          await reloadStatus()
          await options.onClosureChanged?.()
        }
        return false
      } finally {
        closeInFlightRef.current = false
        setIsProcessing(false)
      }
    },
    [
      activeRole,
      canQueryClosure,
      closureStatus,
      isIntegrationMode,
      isProcessing,
      options,
      reloadStatus,
      summary,
      tender,
      tenderId,
    ],
  )

  const resetDemoClosure = useCallback(async (): Promise<boolean> => {
    if (isIntegrationMode || !tender || isProcessing) {
      return false
    }
    setActionError(null)
    setCloseNotice(null)
    setIsProcessing(true)
    try {
      await resetDemoTenderClosureState(tender.id)
      await options.onClosureChanged?.()
      return true
    } catch (err) {
      setActionError(
        extractAuthErrorMessage(err, 'Unable to reset demo closure state.'),
      )
      return false
    } finally {
      setIsProcessing(false)
    }
  }, [isIntegrationMode, isProcessing, options, tender])

  return {
    summary,
    isEndpointEnabled,
    isLoadingStatus,
    statusError,
    isProcessing,
    actionError: actionError ?? tender?.closureError ?? null,
    closeNotice,
    reloadStatus,
    closeTender,
    resetDemoClosure,
  }
}
