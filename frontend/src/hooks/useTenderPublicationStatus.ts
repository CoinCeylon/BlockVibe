import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { tenderAdapter } from '../services/adapters/tenderAdapter'
import { authSession } from '../services/api/authSession'
import type { TenderPublicationStatus } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import { useAuth } from './useAuth'

export function useTenderPublicationStatus(tenderId?: string) {
  const { user, activeOrganization } = useAuth()
  const integrationMode = isIntegrationMode()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const canFetchBuyerPublication =
    integrationMode &&
    Boolean(tenderId) &&
    Boolean(user) &&
    activeRole === 'buyer' &&
    Boolean(activeOrgId)

  const [publicationStatus, setPublicationStatus] =
    useState<TenderPublicationStatus | null>(null)
  const [isLoading, setIsLoading] = useState(canFetchBuyerPublication)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const clear = () => {
      setPublicationStatus(null)
      setError(null)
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

  const reload = useCallback(async () => {
    if (!canFetchBuyerPublication || !tenderId) {
      setPublicationStatus(null)
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    setError(null)
    try {
      const status = await tenderAdapter.getTenderPublicationStatus(tenderId, {
        role: activeRole,
      })
      setPublicationStatus(status)
    } catch (err) {
      setPublicationStatus(null)
      setError(
        extractAuthErrorMessage(
          err,
          'Unable to retrieve tender publication status.',
        ),
      )
    } finally {
      setIsLoading(false)
    }
  }, [activeRole, canFetchBuyerPublication, tenderId])

  useEffect(() => {
    if (!canFetchBuyerPublication || !tenderId) {
      return
    }

    const controller = new AbortController()
    let active = true

    tenderAdapter
      .getTenderPublicationStatus(
        tenderId,
        { role: activeRole },
        controller.signal,
      )
      .then((status) => {
        if (!active) return
        setPublicationStatus(status)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        setPublicationStatus(null)
        setError(
          extractAuthErrorMessage(
            err,
            'Unable to retrieve tender publication status.',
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
  }, [activeOrgId, activeRole, canFetchBuyerPublication, tenderId])

  return {
    publicationStatus,
    isLoading,
    error,
    isAvailableInCurrentMode: canFetchBuyerPublication,
    reload,
  }
}
