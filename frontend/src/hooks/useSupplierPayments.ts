import { useCallback, useEffect, useState } from 'react'
import { escrowService } from '../services/escrowService'
import { getSupplierTransactions } from '../services/transactionService'
import type { EscrowRecord } from '../types/escrow'
import type { EscrowTransactionRecord } from '../types/transaction'
import { useAuth } from './useAuth'

export function useSupplierPayments() {
  const { user } = useAuth()
  const supplierId = user?.id
  const [escrows, setEscrows] = useState<EscrowRecord[]>([])
  const [transactions, setTransactions] = useState<EscrowTransactionRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(supplierId))
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!supplierId) return
    setIsLoading(true)
    setError(null)
    try {
      const [escrowData, txData] = await Promise.all([
        escrowService.getSupplierEscrows(supplierId),
        getSupplierTransactions(supplierId),
      ])
      setEscrows(escrowData)
      setTransactions(txData)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load supplier payment escrows.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [supplierId])

  useEffect(() => {
    if (!supplierId) return
    let active = true
    Promise.all([
      escrowService.getSupplierEscrows(supplierId),
      getSupplierTransactions(supplierId),
    ])
      .then(([escrowData, txData]) => {
        if (!active) return
        setEscrows(escrowData)
        setTransactions(txData)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load supplier payment escrows.',
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [supplierId])

  return { escrows, transactions, isLoading, error, reload }
}

export function useSupplierPaymentDetails(escrowId: string | undefined) {
  const { user } = useAuth()
  const supplierId = user?.id
  const [escrow, setEscrow] = useState<EscrowRecord | null>(null)
  const [transactions, setTransactions] = useState<EscrowTransactionRecord[]>([])
  const [accessDenied, setAccessDenied] = useState<boolean>(false)
  const [isLoading, setIsLoading] = useState<boolean>(
    Boolean(escrowId && supplierId),
  )
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!escrowId || !supplierId) return
    setIsLoading(true)
    setError(null)
    try {
      const result = await escrowService.getSupplierEscrowById(
        escrowId,
        supplierId,
      )
      setAccessDenied(result.accessDenied)
      setEscrow(result.escrow)
      if (result.escrow) {
        const txList = await escrowService.getTransactionHistory(result.escrow.id)
        setTransactions(txList)
      } else {
        setTransactions([])
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load supplier payment details.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [escrowId, supplierId])

  useEffect(() => {
    if (!escrowId || !supplierId) return
    let active = true
    escrowService
      .getSupplierEscrowById(escrowId, supplierId)
      .then(async (result) => {
        if (!active) return
        setAccessDenied(result.accessDenied)
        setEscrow(result.escrow)
        if (result.escrow) {
          const txList = await escrowService.getTransactionHistory(
            result.escrow.id,
          )
          if (active) setTransactions(txList)
        } else {
          setTransactions([])
        }
      })
      .catch((err) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load supplier payment details.',
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [escrowId, supplierId])

  return { escrow, transactions, accessDenied, isLoading, error, reload }
}
