import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { useAuth } from './useAuth'
import { tenderAdapter } from '../services/adapters/tenderAdapter'
import { getSupplierQuotations } from '../services/quotationService'
import { getSupplierProfile } from '../services/supplierService'
import type { QuotationRecord } from '../types/quotation'
import type { SupplierProfile } from '../types/supplier'
import type { Tender } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'

export function useSupplierDashboard() {
  const { user } = useAuth()
  const integrationMode = isIntegrationMode()

  const [availableTenders, setAvailableTenders] = useState<Tender[]>([])
  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [profile, setProfile] = useState<SupplierProfile | null>(null)
  const [isLoading, setIsLoading] = useState(Boolean(user))
  const [error, setError] = useState<string | null>(null)
  const [pendingModulesNotice, setPendingModulesNotice] = useState<string | null>(
    integrationMode
      ? 'Published tenders use the real Tender API. Quotations, Midnight verification, delivery, and Cardano payment escrow modules are pending backend integration.'
      : null,
  )

  const refresh = useCallback(async () => {
    if (!user) return
    setIsLoading(true)
    setError(null)
    try {
      if (integrationMode) {
        const tenders = await tenderAdapter.getAvailableTenders()
        setAvailableTenders(tenders)
        setQuotations([])
        setProfile(null)
        setPendingModulesNotice(
          'Published tenders use the real Tender API. Quotations, Midnight verification, delivery, and Cardano payment escrow modules are pending backend integration.',
        )
        return
      }

      const [tenders, myQuotations, myProfile] = await Promise.all([
        tenderAdapter.getAvailableTenders(),
        getSupplierQuotations(user.id),
        getSupplierProfile(user),
      ])
      setAvailableTenders(tenders)
      setQuotations(myQuotations)
      setProfile(myProfile)
      setPendingModulesNotice(null)
    } catch (err) {
      setError(
        extractAuthErrorMessage(
          err,
          'Unable to load supplier dashboard data.',
        ),
      )
    } finally {
      setIsLoading(false)
    }
  }, [integrationMode, user])

  useEffect(() => {
    if (!user) return
    let active = true

    const load = async () => {
      if (integrationMode) {
        const tenders = await tenderAdapter.getAvailableTenders()
        return {
          tenders,
          myQuotations: [] as QuotationRecord[],
          myProfile: null as SupplierProfile | null,
        }
      }

      const [tenders, myQuotations, myProfile] = await Promise.all([
        tenderAdapter.getAvailableTenders(),
        getSupplierQuotations(user.id),
        getSupplierProfile(user),
      ])
      return { tenders, myQuotations, myProfile }
    }

    load()
      .then(({ tenders, myQuotations, myProfile }) => {
        if (!active) return
        setAvailableTenders(tenders)
        setQuotations(myQuotations)
        setProfile(myProfile)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          extractAuthErrorMessage(
            err,
            'Unable to load supplier dashboard data.',
          ),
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
  }, [integrationMode, user])

  return {
    availableTenders,
    quotations,
    profile,
    isLoading,
    error,
    pendingModulesNotice,
    refresh,
  }
}
