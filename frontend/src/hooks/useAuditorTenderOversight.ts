import { useCallback, useEffect, useState } from 'react'
import { auditAdapter } from '../services/adapters/auditAdapter'
import { authSession } from '../services/api/authSession'
import type {
  AuditorTenderEventsPage,
  AuditorTenderRecordsSummary,
} from '../types/audit'
import {
  DEFAULT_AUDITOR_EVENTS_LIMIT,
  formatAuditorIntegrationError,
} from '../utils/auditorIntegration'
import { useAuth } from './useAuth'
import { useIntegrationMode } from './useIntegrationMode'

export interface UseAuditorTenderOversightOptions {
  tenderId?: string | null
  limit?: number
}

interface ScopedAuditorFetchState {
  scopeKey: string
  records: AuditorTenderRecordsSummary | null
  eventsPage: AuditorTenderEventsPage | null
  error: string | null
}

export function useAuditorTenderOversight(
  options: UseAuditorTenderOversightOptions = {},
) {
  const { user, activeOrganization } = useAuth()
  const { isIntegrationMode: integrationMode, featureFlags } =
    useIntegrationMode()

  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null
  const tenderId = options.tenderId?.trim() || null
  const limit = options.limit ?? DEFAULT_AUDITOR_EVENTS_LIMIT

  const isAuditorEndpointEnabled =
    integrationMode &&
    featureFlags.enableBackendApi &&
    featureFlags.enableAuditorIntegration

  const canQueryAuditor =
    isAuditorEndpointEnabled &&
    Boolean(tenderId) &&
    Boolean(user) &&
    activeRole === 'auditor' &&
    Boolean(activeOrgId)

  const [offset, setOffset] = useState(0)
  const currentScopeKey =
    canQueryAuditor && tenderId
      ? `${activeOrgId ?? ''}:${tenderId}:${limit}:${offset}`
      : null

  const [fetchState, setFetchState] = useState<ScopedAuditorFetchState | null>(
    null,
  )
  const [isReloading, setIsReloading] = useState(false)

  useEffect(() => {
    const clearSessionState = () => {
      setFetchState(null)
      setOffset(0)
      setIsReloading(false)
    }

    const unsubSession = authSession.subscribeSessionCleared(clearSessionState)
    const unsubOrg = authSession.subscribeOrganizationChanged(clearSessionState)
    return () => {
      unsubSession()
      unsubOrg()
    }
  }, [])

  const reload = useCallback(async () => {
    if (!canQueryAuditor || !tenderId || !currentScopeKey) {
      setFetchState(null)
      setIsReloading(false)
      return
    }

    setIsReloading(true)
    try {
      const [records, eventsPage] = await Promise.all([
        auditAdapter.getAuditorTenderOversightRecords(tenderId, {
          role: activeRole,
          activeOrgId,
        }),
        auditAdapter.getAuditorTenderOversightEvents(
          tenderId,
          { limit, offset },
          { role: activeRole, activeOrgId },
        ),
      ])
      setFetchState({
        scopeKey: currentScopeKey,
        records,
        eventsPage,
        error: null,
      })
    } catch (err) {
      setFetchState({
        scopeKey: currentScopeKey,
        records: null,
        eventsPage: null,
        error: formatAuditorIntegrationError(
          err,
          'Unable to retrieve auditor tender records or events.',
        ),
      })
    } finally {
      setIsReloading(false)
    }
  }, [activeOrgId, activeRole, canQueryAuditor, currentScopeKey, limit, offset, tenderId])

  useEffect(() => {
    if (!currentScopeKey || !tenderId) {
      return
    }

    const controller = new AbortController()
    let active = true

    Promise.all([
      auditAdapter.getAuditorTenderOversightRecords(
        tenderId,
        { role: activeRole, activeOrgId },
        controller.signal,
      ),
      auditAdapter.getAuditorTenderOversightEvents(
        tenderId,
        { limit, offset },
        { role: activeRole, activeOrgId },
        controller.signal,
      ),
    ])
      .then(([records, eventsPage]) => {
        if (!active) return
        setFetchState({
          scopeKey: currentScopeKey,
          records,
          eventsPage,
          error: null,
        })
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        setFetchState({
          scopeKey: currentScopeKey,
          records: null,
          eventsPage: null,
          error: formatAuditorIntegrationError(
            err,
            'Unable to retrieve auditor tender records or events.',
          ),
        })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [activeOrgId, activeRole, currentScopeKey, limit, offset, tenderId])

  const records =
    integrationMode && currentScopeKey && fetchState?.scopeKey === currentScopeKey
      ? fetchState.records
      : null
  const eventsPage =
    integrationMode && currentScopeKey && fetchState?.scopeKey === currentScopeKey
      ? fetchState.eventsPage
      : null
  const error =
    integrationMode && currentScopeKey && fetchState?.scopeKey === currentScopeKey
      ? fetchState.error
      : null
  const isLoading = Boolean(
    integrationMode &&
      currentScopeKey &&
      (isReloading || fetchState?.scopeKey !== currentScopeKey),
  )

  const goToNextPage = useCallback(() => {
    if (eventsPage?.hasNextPage) {
      setOffset((prev) => prev + limit)
    }
  }, [eventsPage, limit])

  const goToPrevPage = useCallback(() => {
    setOffset((prev) => Math.max(0, prev - limit))
  }, [limit])

  return {
    records,
    eventsPage,
    offset,
    limit,
    isAuditorEndpointEnabled,
    isIntegrationAuditorDisabled: integrationMode && !isAuditorEndpointEnabled,
    isLoading,
    error,
    reload,
    goToNextPage,
    goToPrevPage,
  }
}
