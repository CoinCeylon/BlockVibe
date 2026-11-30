import { useCallback, useEffect, useState } from 'react'
import { getAvailableTenders } from '../services/tenderService'
import type { Tender } from '../types/tender'

export function useAvailableTenders() {
  const [tenders, setTenders] = useState<Tender[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const list = await getAvailableTenders()
      setTenders(list)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load available tenders.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    getAvailableTenders()
      .then((list) => {
        if (!active) return
        setTenders(list)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load available tenders.',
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

  return {
    tenders,
    isLoading,
    error,
    refresh,
  }
}
