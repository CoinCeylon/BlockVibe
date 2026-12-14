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

export type FundingModalStep =
  | 'review-contract'
  | 'review-settlement'
  | 'confirm'
  | 'status'

export function useEscrowFunding() {
  const { user } = useAuth()
  const { wallet, refreshBalance } = useWallet()
  const [step, setStep] = useState<FundingModalStep>('review-contract')
  const [prepared, setPrepared] = useState<PreparedTransactionSummary | null>(null)
  const [isPreparing, setIsPreparing] = useState<boolean>(false)
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [resultEscrow, setResultEscrow] = useState<EscrowRecord | null>(null)
  const [resultTransaction, setResultTransaction] =
    useState<EscrowTransactionRecord | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reset = useCallback(() => {
    setStep('review-contract')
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
        const summary = await escrowService.prepareFundingTransaction(
          escrowId,
          wallet,
        )
        setPrepared(summary)
        setStep('review-settlement')
        return summary
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to prepare escrow funding summary.',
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
        const response = await escrowService.submitFundingTransaction(
          escrowId,
          wallet,
          actorName,
          outcome,
        )
        setResultEscrow(response.escrow)
        setResultTransaction(response.transaction)
        setStep('status')
        await refreshBalance()
        return response
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to submit escrow funding transaction.',
        )
        return null
      } finally {
        setIsSubmitting(false)
      }
    },
    [wallet, actorName, refreshBalance],
  )

  return {
    step,
    setStep,
    prepared,
    isPreparing,
    isSubmitting,
    resultEscrow,
    resultTransaction,
    error,
    setError,
    reset,
    prepare,
    submit,
  }
}
