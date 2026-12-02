import { useCallback, useEffect, useState } from 'react'
import { useAuth } from './useAuth'
import { tenderAdapter } from '../services/adapters/tenderAdapter'
import type { ProcurementActivityItem } from '../types/procurement'
import type { Tender } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'

const DEFAULT_API_LIMIT = 50

export function useTenders(initialLimit = DEFAULT_API_LIMIT) {
  const { activeOrganization } = useAuth()
  const orgName = activeOrganization?.organizationName
  const orgId = activeOrganization?.organizationId ?? null

  const [tenders, setTenders] = useState<Tender[]>([])
  const [activities, setActivities] = useState<ProcurementActivityItem[]>([])
  const [limit] = useState(Math.min(100, Math.max(1, initialLimit)))
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [actionBusyId, setActionBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadPage = useCallback(
    async (nextOffset = offset) => {
      setIsLoading(true)
      setError(null)
      try {
        const [page, activityList] = await Promise.all([
          tenderAdapter.listTendersPage({ limit, offset: nextOffset }, orgName),
          tenderAdapter.getProcurementActivities(),
        ])
        setTenders(page.items)
        setOffset(page.offset)
        setHasMore(page.hasMore)
        setActivities(activityList)
      } catch (err) {
        setError(
          extractAuthErrorMessage(err, 'Unable to load tender records.'),
        )
      } finally {
        setIsLoading(false)
      }
    },
    [limit, offset, orgName],
  )

  useEffect(() => {
    let active = true
    Promise.all([
      tenderAdapter.listTendersPage({ limit, offset }, orgName),
      tenderAdapter.getProcurementActivities(),
    ])
      .then(([page, activityList]) => {
        if (!active) return
        setTenders(page.items)
        setHasMore(page.hasMore)
        setActivities(activityList)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          extractAuthErrorMessage(err, 'Unable to load tender records.'),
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
  }, [limit, offset, orgId, orgName])

  const runMutation = useCallback(
    async (id: string, action: () => Promise<unknown>) => {
      setActionBusyId(id)
      setError(null)
      try {
        await action()
        await loadPage(offset)
      } catch (err) {
        setError(
          extractAuthErrorMessage(err, 'Unable to complete action.'),
        )
        throw err
      } finally {
        setActionBusyId(null)
      }
    },
    [loadPage, offset],
  )

  const cancelDraftWithRevision = useCallback(
    async (
      tender: Tender,
      reason: string,
    ) => {
      return runMutation(tender.id, async () => {
        let ruleVersion = tender.ruleVersion
        if (typeof ruleVersion !== 'number') {
          const detail = await tenderAdapter.getTenderById(tender.id, orgName)
          ruleVersion = detail?.ruleVersion
        }
        await tenderAdapter.cancelDraftTender(
          tender.id,
          ruleVersion,
          reason,
          orgName,
        )
      })
    },
    [orgName, runMutation],
  )

  return {
    tenders,
    activities,
    limit,
    offset,
    hasMore,
    isLoading,
    actionBusyId,
    error,
    refresh: () => loadPage(offset),
    nextBackendPage: () => setOffset((prev) => prev + limit),
    previousBackendPage: () =>
      setOffset((prev) => Math.max(0, prev - limit)),
    publishDraft: (id: string) =>
      runMutation(id, () => tenderAdapter.publishDraftTender(id)),
    duplicateTender: (id: string) =>
      runMutation(id, () => tenderAdapter.duplicateDraftTender(id)),
    removeDraft: (id: string) =>
      runMutation(id, () => tenderAdapter.deleteDraftTender(id)),
    cancelExistingTender: (tenderOrId: Tender | string, reason?: string) => {
      if (typeof tenderOrId === 'string') {
        return runMutation(tenderOrId, async () => {
          const detail = await tenderAdapter.getTenderById(tenderOrId, orgName)
          await tenderAdapter.cancelDraftTender(
            tenderOrId,
            detail?.ruleVersion,
            reason,
            orgName,
          )
        })
      }
      return cancelDraftWithRevision(
        tenderOrId,
        reason ?? 'Procurement requirements changed.',
      )
    },
  }
}
