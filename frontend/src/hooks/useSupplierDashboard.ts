import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { quotationAdapter } from '../services/adapters/quotationAdapter'
import { tenderAdapter } from '../services/adapters/tenderAdapter'
import { authSession } from '../services/api/authSession'
import { getSupplierProfile } from '../services/supplierService'
import type { QuotationRecord } from '../types/quotation'
import type { SupplierProfile } from '../types/supplier'
import type { Tender } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import { useAuth } from './useAuth'

const INTEGRATION_PENDING_NOTICE =
  'Open tenders use the real Tender API and supplier quotation drafts use the real Quotation API. Final quotation submission, AI extraction, Midnight verification, evaluation, delivery, and Cardano payment escrow remain pending future backend integration.'

export function useSupplierDashboard() {
  const { user, activeOrganization } = useAuth()
  const integrationMode = isIntegrationMode()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const [availableTenders, setAvailableTenders] = useState<Tender[]>([])
  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [quotationsUnavailable, setQuotationsUnavailable] =
    useState(integrationMode)
  const [quotationsError, setQuotationsError] = useState<string | null>(null)
  const [profile, setProfile] = useState<SupplierProfile | null>(null)
  const [isLoading, setIsLoading] = useState(Boolean(user))
  const [error, setError] = useState<string | null>(null)
  const [pendingModulesNotice, setPendingModulesNotice] = useState<string | null>(
    integrationMode ? INTEGRATION_PENDING_NOTICE : null,
  )

  useEffect(() => {
    const clear = () => {
      setAvailableTenders([])
      setQuotations([])
      setProfile(null)
      setError(null)
      setQuotationsError(null)
    }

    const unsubSession = authSession.subscribeSessionCleared(clear)
    const unsubOrg = authSession.subscribeOrganizationChanged(() => {
      clear()
    })

    return () => {
      unsubSession()
      unsubOrg()
    }
  }, [])

  const loadDashboardPayload = useCallback(
    async (signal?: AbortSignal) => {
      if (!user) {
        return {
          tenders: [] as Tender[],
          myQuotations: [] as QuotationRecord[],
          myProfile: null as SupplierProfile | null,
          tendersError: null as string | null,
          quoteError: null as string | null,
          quotesUnavailable: integrationMode,
        }
      }

      if (integrationMode) {
        const canFetchQuotations =
          activeRole === 'supplier' && Boolean(activeOrgId)

        const [tendersResult, quotationsResult] = await Promise.allSettled([
          tenderAdapter.getAvailableTenders(),
          canFetchQuotations
            ? quotationAdapter.listSupplierQuotationsPage(
                { limit: 50, offset: 0 },
                { supplierId: user.id, role: activeRole },
                signal,
              )
            : Promise.reject(
                new Error(
                  'Supplier quotation records require an active supplier organization membership.',
                ),
              ),
        ])

        const tenders =
          tendersResult.status === 'fulfilled' ? tendersResult.value : []
        const tendersError =
          tendersResult.status === 'rejected'
            ? extractAuthErrorMessage(
                tendersResult.reason,
                'Unable to load available tenders.',
              )
            : null

        const myQuotations =
          quotationsResult.status === 'fulfilled'
            ? quotationsResult.value.items
            : []
        const quoteError =
          quotationsResult.status === 'rejected'
            ? extractAuthErrorMessage(
                quotationsResult.reason,
                'Unable to load supplier quotations.',
              )
            : null

        return {
          tenders,
          myQuotations,
          myProfile: null as SupplierProfile | null,
          tendersError,
          quoteError,
          quotesUnavailable: quotationsResult.status !== 'fulfilled',
        }
      }

      const [tenders, page, myProfile] = await Promise.all([
        tenderAdapter.getAvailableTenders(),
        quotationAdapter.listSupplierQuotationsPage(
          { limit: 50, offset: 0 },
          { supplierId: user.id, role: activeRole },
          signal,
        ),
        getSupplierProfile(user),
      ])

      return {
        tenders,
        myQuotations: page.items,
        myProfile,
        tendersError: null,
        quoteError: null,
        quotesUnavailable: false,
      }
    },
    [activeOrgId, activeRole, integrationMode, user],
  )

  const refresh = useCallback(async () => {
    if (!user) return
    setIsLoading(true)
    setError(null)
    setQuotationsError(null)
    try {
      const payload = await loadDashboardPayload()
      setAvailableTenders(payload.tenders)
      setQuotations(payload.myQuotations)
      setProfile(payload.myProfile)
      setQuotationsUnavailable(payload.quotesUnavailable)
      setQuotationsError(payload.quoteError)
      setError(payload.tendersError)
      setPendingModulesNotice(
        integrationMode ? INTEGRATION_PENDING_NOTICE : null,
      )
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
  }, [integrationMode, loadDashboardPayload, user])

  useEffect(() => {
    if (!user) return
    const controller = new AbortController()
    let active = true

    loadDashboardPayload(controller.signal)
      .then((payload) => {
        if (!active) return
        setAvailableTenders(payload.tenders)
        setQuotations(payload.myQuotations)
        setProfile(payload.myProfile)
        setQuotationsUnavailable(payload.quotesUnavailable)
        setQuotationsError(payload.quoteError)
        setError(payload.tendersError)
        setPendingModulesNotice(
          integrationMode ? INTEGRATION_PENDING_NOTICE : null,
        )
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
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
      controller.abort()
    }
  }, [integrationMode, loadDashboardPayload, user])

  return {
    availableTenders,
    quotations,
    quotationsUnavailable,
    quotationsError,
    profile,
    isLoading,
    error,
    pendingModulesNotice,
    refresh,
  }
}
