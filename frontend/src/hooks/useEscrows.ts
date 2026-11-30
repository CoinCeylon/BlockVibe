import { useCallback, useEffect, useState } from 'react'
import { escrowService } from '../services/escrowService'
import { getEscrowTransactions } from '../services/transactionService'
import type { EscrowRecord } from '../types/escrow'
import type { EscrowTransactionRecord } from '../types/transaction'

export function useEscrows() {
  const [escrows, setEscrows] = useState<EscrowRecord[]>([])
  const [transactions, setTransactions] = useState<EscrowTransactionRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [escrowData, txData] = await Promise.all([
        escrowService.getEscrows(),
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
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([escrowService.getEscrows(), getEscrowTransactions()])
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
  }, [])

  return { escrows, transactions, isLoading, error, reload }
}

export function useEscrowDetails(escrowId: string | undefined) {
  const [escrow, setEscrow] = useState<EscrowRecord | null>(null)
  const [transactions, setTransactions] = useState<EscrowTransactionRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(escrowId))
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!escrowId) return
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
  }, [escrowId])

  useEffect(() => {
    if (!escrowId) return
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
  }, [escrowId])

  return { escrow, transactions, isLoading, error, reload }
}
