import { useCallback, useEffect, useState } from 'react'
import { escrowService } from '../services/escrowService'
import type { EscrowTransactionRecord } from '../types/transaction'

export function useTransactionStatus(txId: string | undefined) {
  const [transaction, setTransaction] = useState<EscrowTransactionRecord | null>(
    null,
  )
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(txId))
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!txId) return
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
  }, [txId])

  useEffect(() => {
    if (!txId) return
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
  }, [txId])

  return { transaction, isLoading, error, refresh }
}
