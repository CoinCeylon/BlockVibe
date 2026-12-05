import { useCallback, useEffect, useState } from 'react'
import { verificationService } from '../services/verificationService'
import type { VerificationRequestHistoryItem } from '../types/verification'

export function useVerificationHistory(supplierId?: string) {
  const [history, setHistory] = useState<VerificationRequestHistoryItem[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const refresh = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await verificationService.getVerificationHistory(supplierId)
      setHistory(res.data)
    } finally {
      setIsLoading(false)
    }
  }, [supplierId])

  useEffect(() => {
    let active = true
    verificationService
      .getVerificationHistory(supplierId)
      .then((res) => {
        if (active) {
          setHistory(res.data)
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [supplierId])

  return {
    history,
    isLoading,
    refresh,
  }
}
