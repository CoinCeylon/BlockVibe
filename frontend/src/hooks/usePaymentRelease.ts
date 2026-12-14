import { useCallback, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import {
  escrowService,
  type FundingSimulationOutcome,
  type PreparedTransactionSummary,
} from '../services/escrowService'
import type { EscrowRecord } from '../types/escrow'
import type { EscrowTransactionRecord } from '../types/transaction'
import { useAuth } from './useAuth'
import { useWallet } from './useWallet'

export function usePaymentRelease() {
  const { user } = useAuth()
  const { wallet, refreshBalance } = useWallet()
  const [prepared, setPrepared] = useState<PreparedTransactionSummary | null>(null)
  const [isPreparing, setIsPreparing] = useState<boolean>(false)
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [resultEscrow, setResultEscrow] = useState<EscrowRecord | null>(null)
  const [resultTransaction, setResultTransaction] =
    useState<EscrowTransactionRecord | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reset = useCallback(() => {
    setPrepared(null)
    setIsPreparing(false)
    setIsSubmitting(false)
    setResultEscrow(null)
    setResultTransaction(null)
    setError(null)
  }, [])

  const prepare = useCallback(
    async (escrowId: string) => {
      if (isIntegrationMode()) return null
      setIsPreparing(true)
      setError(null)
      try {
        const summary = await escrowService.prepareReleaseTransaction(
          escrowId,
          wallet,
        )
        setPrepared(summary)
        return summary
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to prepare payment release.',
        )
        return null
      } finally {
        setIsPreparing(false)
      }
    },
    [wallet],
  )

  const actorName = user?.fullName || 'Procurement Officer'

  const submit = useCallback(
    async (
      escrowId: string,
      outcome: FundingSimulationOutcome = 'confirmed',
    ) => {
      if (isIntegrationMode()) return null
      setIsSubmitting(true)
      setError(null)
      try {
        const response = await escrowService.submitReleaseTransaction(
          escrowId,
          wallet,
          actorName,
          outcome,
        )
        setResultEscrow(response.escrow)
        setResultTransaction(response.transaction)
        await refreshBalance()
        return response
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to release escrow payout.',
        )
        return null
      } finally {
        setIsSubmitting(false)
      }
    },
    [wallet, actorName, refreshBalance],
  )

  return {
    prepared,
    isPreparing,
    isSubmitting,
    resultEscrow,
    resultTransaction,
    error,
    reset,
    prepare,
    submit,
  }
}
