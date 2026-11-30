import { useCallback, useEffect, useState } from 'react'
import { checkAllIntegrationStatuses } from '../services/adapters/statusAdapter'
import type { IntegrationStatusItem } from '../types/integration'

export function useServiceStatus() {
  const [statuses, setStatuses] = useState<IntegrationStatusItem[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const next = await checkAllIntegrationStatuses()
      setStatuses(next)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to evaluate module integration statuses.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    checkAllIntegrationStatuses()
      .then((next) => {
        if (active) setStatuses(next)
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to evaluate module integration statuses.',
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return { statuses, isLoading, error, refresh }
}
