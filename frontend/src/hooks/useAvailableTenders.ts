import { useCallback, useEffect, useState } from 'react'
import { tenderAdapter } from '../services/adapters/tenderAdapter'
import type { Tender } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import { useAuth } from './useAuth'

const DEFAULT_API_LIMIT = 50

export function useAvailableTenders(initialLimit = DEFAULT_API_LIMIT) {
  const { activeOrganization } = useAuth()
  const orgId = activeOrganization?.organizationId ?? null

  const [tenders, setTenders] = useState<Tender[]>([])
  const [limit] = useState(Math.min(100, Math.max(1, initialLimit)))
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(
    async (targetOffset = offset) => {
      setIsLoading(true)
      setError(null)
      try {
        const page = await tenderAdapter.listTendersPage({
          limit,
          offset: targetOffset,
        })
        setTenders(page.items)
        setOffset(page.offset)
        setHasMore(page.hasMore)
      } catch (err) {
        setError(
          extractAuthErrorMessage(err, 'Unable to load available tenders.'),
        )
      } finally {
        setIsLoading(false)
      }
    },
    [limit, offset],
  )

  useEffect(() => {
    let active = true
    tenderAdapter
      .listTendersPage({ limit, offset })
      .then((page) => {
        if (!active) return
        setTenders(page.items)
        setHasMore(page.hasMore)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          extractAuthErrorMessage(err, 'Unable to load available tenders.'),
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
  }, [limit, offset, orgId])

  return {
    tenders,
    limit,
    offset,
    hasMore,
    isLoading,
    error,
    refresh: () => refresh(offset),
    nextBackendPage: () => setOffset((prev) => prev + limit),
    previousBackendPage: () => setOffset((prev) => Math.max(0, prev - limit)),
  }
}
