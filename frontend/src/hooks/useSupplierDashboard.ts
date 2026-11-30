import { useCallback, useEffect, useState } from 'react'
import { useAuth } from './useAuth'
import { getSupplierQuotations } from '../services/quotationService'
import { getSupplierProfile } from '../services/supplierService'
import { getAvailableTenders } from '../services/tenderService'
import type { QuotationRecord } from '../types/quotation'
import type { SupplierProfile } from '../types/supplier'
import type { Tender } from '../types/tender'

export function useSupplierDashboard() {
  const { user } = useAuth()
  const [availableTenders, setAvailableTenders] = useState<Tender[]>([])
  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [profile, setProfile] = useState<SupplierProfile | null>(null)
  const [isLoading, setIsLoading] = useState(Boolean(user))
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!user) return
    setIsLoading(true)
    setError(null)
    try {
      const [tenders, myQuotations, myProfile] = await Promise.all([
        getAvailableTenders(),
        getSupplierQuotations(user.id),
        getSupplierProfile(user),
      ])
      setAvailableTenders(tenders)
      setQuotations(myQuotations)
      setProfile(myProfile)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load supplier dashboard data.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!user) return
    let active = true
    Promise.all([
      getAvailableTenders(),
      getSupplierQuotations(user.id),
      getSupplierProfile(user),
    ])
      .then(([tenders, myQuotations, myProfile]) => {
        if (!active) return
        setAvailableTenders(tenders)
        setQuotations(myQuotations)
        setProfile(myProfile)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load supplier dashboard data.',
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

  return {
    availableTenders,
    quotations,
    profile,
    isLoading,
    error,
    refresh,
  }
}
