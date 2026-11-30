import { useCallback, useEffect, useState } from 'react'
import {
  deleteQuotationDraft,
  getSupplierQuotations,
  withdrawQuotation,
} from '../services/quotationService'
import type { QuotationRecord } from '../types/quotation'
import { useAuth } from './useAuth'

export function useSupplierQuotations() {
  const { user } = useAuth()
  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [isLoading, setIsLoading] = useState(Boolean(user))
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!user) return
    setIsLoading(true)
    setError(null)
    try {
      const list = await getSupplierQuotations(user.id)
      setQuotations(list)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load supplier quotations.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!user) return
    let active = true
    getSupplierQuotations(user.id)
      .then((list) => {
        if (!active) return
        setQuotations(list)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load supplier quotations.',
        )
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [user])

  const removeDraft = useCallback(
    async (id: string) => {
      if (!user) return
      setBusyId(id)
      setError(null)
      try {
        await deleteQuotationDraft(id, user.id)
        await refresh()
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to delete draft.',
        )
      } finally {
        setBusyId(null)
      }
    },
    [user, refresh],
  )

  const withdrawSubmission = useCallback(
    async (id: string) => {
      if (!user) return
      setBusyId(id)
      setError(null)
      try {
        await withdrawQuotation(id, user.id)
        await refresh()
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to withdraw quotation.',
        )
      } finally {
        setBusyId(null)
      }
    },
    [user, refresh],
  )

  return {
    quotations,
    isLoading,
    busyId,
    error,
    refresh,
    removeDraft,
    withdrawSubmission,
  }
}
