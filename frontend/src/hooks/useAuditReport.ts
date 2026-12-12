import { useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { getAuditReport } from '../services/reportService'
import type { ProcurementAuditReportData } from '../types/report'
import { useAuth } from './useAuth'

export function useAuditReport(tenderId: string | undefined) {
  const { user } = useAuth()
  const integrationMode = isIntegrationMode()
  const generatedBy = user?.fullName || 'Auditor (Demo Oversight)'

  const [report, setReport] = useState<ProcurementAuditReportData | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(
    !integrationMode && Boolean(tenderId),
  )
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (integrationMode || !tenderId) return
    let active = true
    getAuditReport(tenderId, generatedBy)
      .then((data) => {
        if (active) setReport(data)
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to compile procurement audit report.',
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [integrationMode, tenderId, generatedBy])

  return {
    report: integrationMode ? null : report,
    isLoading: integrationMode ? false : isLoading,
    error: integrationMode ? null : error,
  }
}
