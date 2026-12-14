import { useCallback, useEffect, useState } from 'react'
import { escrowAdapter } from '../services/adapters/escrowAdapter'
import { escrowService } from '../services/escrowService'
import { getEscrowTransactions } from '../services/transactionService'
import type { EscrowRecord } from '../types/escrow'
import type { EscrowTransactionRecord } from '../types/transaction'
import { useIntegrationMode } from './useIntegrationMode'

export function useEscrows() {
  const { isIntegrationMode } = useIntegrationMode()
  const [escrows, setEscrows] = useState<EscrowRecord[]>([])
  const [transactions, setTransactions] = useState<EscrowTransactionRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(!isIntegrationMode)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (isIntegrationMode) {
      setEscrows([])
      setTransactions([])
      setError(null)
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    setError(null)
    try {
      const [escrowData, txData] = await Promise.all([
        escrowAdapter.getEscrows(),
        getEscrowTransactions(),
      ])
      setEscrows(escrowData)
      setTransactions(txData)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load payment escrows.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [isIntegrationMode])

  useEffect(() => {
    if (isIntegrationMode) {
      return
    }
    let active = true
    Promise.all([escrowAdapter.getEscrows(), getEscrowTransactions()])
      .then(([escrowData, txData]) => {
        if (!active) return
        setEscrows(escrowData)
        setTransactions(txData)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setError(
          err instanceof Error ? err.message : 'Unable to load payment escrows.',
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [isIntegrationMode])

  return {
    escrows: isIntegrationMode ? [] : escrows,
    transactions: isIntegrationMode ? [] : transactions,
    isLoading: isIntegrationMode ? false : isLoading,
    error: isIntegrationMode ? null : error,
    reload,
  }
}

export function useEscrowDetails(escrowId: string | undefined) {
  const { isIntegrationMode } = useIntegrationMode()
  const [escrow, setEscrow] = useState<EscrowRecord | null>(null)
  const [transactions, setTransactions] = useState<EscrowTransactionRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(
    !isIntegrationMode && Boolean(escrowId),
  )
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (isIntegrationMode || !escrowId) return
    setIsLoading(true)
    setError(null)
    try {
      const [record, txList] = await Promise.all([
        escrowService.getEscrowById(escrowId),
        getEscrowTransactions(escrowId),
      ])
      setEscrow(record)
      setTransactions(txList)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load escrow details.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [escrowId, isIntegrationMode])

  useEffect(() => {
    if (isIntegrationMode || !escrowId) return
    let active = true
    Promise.all([
      escrowService.getEscrowById(escrowId),
      getEscrowTransactions(escrowId),
    ])
      .then(([record, txList]) => {
        if (!active) return
        setEscrow(record)
        setTransactions(txList)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setError(
          err instanceof Error ? err.message : 'Unable to load escrow details.',
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [escrowId, isIntegrationMode])

  return {
    escrow: isIntegrationMode ? null : escrow,
    transactions: isIntegrationMode ? [] : transactions,
    isLoading: isIntegrationMode ? false : isLoading,
    error: isIntegrationMode ? null : error,
    reload,
  }
}
