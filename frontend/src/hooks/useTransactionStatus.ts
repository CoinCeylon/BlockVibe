import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { escrowService } from '../services/escrowService'
import type { EscrowTransactionRecord } from '../types/transaction'

export function useTransactionStatus(txId: string | undefined) {
  const integrationMode = isIntegrationMode()
  const [transaction, setTransaction] = useState<EscrowTransactionRecord | null>(
    null,
  )
  const [isLoading, setIsLoading] = useState<boolean>(
    !integrationMode && Boolean(txId),
  )
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (integrationMode || !txId) return
    setIsLoading(true)
    setError(null)
    try {
      const record = await escrowService.getTransactionStatus(txId)
      setTransaction(record)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to query transaction status.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [integrationMode, txId])

  useEffect(() => {
    if (integrationMode || !txId) return
    let active = true
    escrowService
      .getTransactionStatus(txId)
      .then((record) => {
        if (active) setTransaction(record)
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Failed to query transaction status.',
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [integrationMode, txId])

  return {
    transaction: integrationMode ? null : transaction,
    isLoading: integrationMode ? false : isLoading,
    error: integrationMode ? null : error,
    refresh,
  }
}
