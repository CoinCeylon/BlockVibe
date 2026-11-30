import { useCallback, useEffect, useState } from 'react'
import {
  cancelTender,
  deleteDraft,
  duplicateTenderAsDraft,
  getProcurementActivities,
  getTenders,
  publishTender,
} from '../services/tenderService'
import type { ProcurementActivityItem } from '../types/procurement'
import type { Tender } from '../types/tender'

export function useTenders() {
  const [tenders, setTenders] = useState<Tender[]>([])
  const [activities, setActivities] = useState<ProcurementActivityItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [actionBusyId, setActionBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [tenderList, activityList] = await Promise.all([
        getTenders(),
        getProcurementActivities(),
      ])
      setTenders(tenderList)
      setActivities(activityList)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load tender records.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([getTenders(), getProcurementActivities()])
      .then(([tenderList, activityList]) => {
        if (!active) return
        setTenders(tenderList)
        setActivities(activityList)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load tender records.',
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
  }, [])

  const runMutation = useCallback(
    async (id: string, action: () => Promise<unknown>) => {
      setActionBusyId(id)
      setError(null)
      try {
        await action()
        await refresh()
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to complete action.',
        )
        throw err
      } finally {
        setActionBusyId(null)
      }
    },
    [refresh],
  )

  return {
    tenders,
    activities,
    isLoading,
    actionBusyId,
    error,
    refresh,
    publishDraft: (id: string) => runMutation(id, () => publishTender(id)),
    duplicateTender: (id: string) =>
      runMutation(id, () => duplicateTenderAsDraft(id)),
    removeDraft: (id: string) => runMutation(id, () => deleteDraft(id)),
    cancelExistingTender: (id: string) =>
      runMutation(id, () => cancelTender(id)),
  }
}
