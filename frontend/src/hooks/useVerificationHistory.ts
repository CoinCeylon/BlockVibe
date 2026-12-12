import { useCallback, useEffect, useState } from 'react'
import { verificationService } from '../services/verificationService'
import type { VerificationRequestHistoryItem } from '../types/verification'
import { useIntegrationMode } from './useIntegrationMode'

export function useVerificationHistory(supplierId?: string) {
  const { isIntegrationMode } = useIntegrationMode()
  const [history, setHistory] = useState<VerificationRequestHistoryItem[]>([])
  const [isLoading, setIsLoading] = useState(!isIntegrationMode)

  const refresh = useCallback(async () => {
    if (isIntegrationMode) {
      setHistory([])
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    try {
      const res = await verificationService.getVerificationHistory(supplierId)
      setHistory(res.data)
    } finally {
      setIsLoading(false)
    }
  }, [isIntegrationMode, supplierId])

  useEffect(() => {
    if (isIntegrationMode) return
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
  }, [isIntegrationMode, supplierId])

  return {
    history: isIntegrationMode ? [] : history,
    isLoading: isIntegrationMode ? false : isLoading,
    refresh,
  }
}
