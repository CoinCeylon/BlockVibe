import { useCallback, useState } from 'react'
import { useAuth } from './useAuth'
import { useIntegrationMode } from './useIntegrationMode'
import {
  executeDemoTenderClosure,
  resetDemoTenderClosureState,
} from '../services/tenderService'
import type { QuotationRecord } from '../types/quotation'
import type { Tender, TenderPublicationStatus } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import { evaluateTenderClosureSummary } from '../utils/tenderClosure'

export function useTenderClosure(
  tender: Tender | null | undefined,
  options: {
    quotations?: QuotationRecord[]
    publicationStatus?: TenderPublicationStatus | null
    onClosureChanged?: () => Promise<void> | void
  } = {},
) {
  const { user, activeOrganization } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const [isProcessing, setIsProcessing] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const summary = evaluateTenderClosureSummary({
    tender,
    quotations: options.quotations,
    publicationStatus: options.publicationStatus,
    isIntegrationMode,
    isProcessing,
    activeRole,
    activeOrganizationId: activeOrgId,
  })

  const closeTender = useCallback(
    async (
      simulateOutcome: 'closed' | 'reconciliation_required' | 'failed' = 'closed',
    ): Promise<boolean> => {
      if (isIntegrationMode || !tender || isProcessing) {
        return false
      }
      if (!summary?.canCloseInDemo) {
        setActionError(
          summary?.closureBlockReason ??
            'Tender is not eligible for closure in its current state.',
        )
        return false
      }

      setActionError(null)
      setIsProcessing(true)
      try {
        await executeDemoTenderClosure(tender.id, { simulateOutcome })
        await options.onClosureChanged?.()
        return true
      } catch (err) {
        setActionError(
          extractAuthErrorMessage(err, 'Unable to execute demo tender closure.'),
        )
        return false
      } finally {
        setIsProcessing(false)
      }
    },
    [isIntegrationMode, isProcessing, options, summary, tender],
  )

  const resetDemoClosure = useCallback(async (): Promise<boolean> => {
    if (isIntegrationMode || !tender || isProcessing) {
      return false
    }
    setActionError(null)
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
    isProcessing,
    actionError: actionError ?? tender?.closureError ?? null,
    closeTender,
    resetDemoClosure,
  }
}
