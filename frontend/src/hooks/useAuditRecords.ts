import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { auditAdapter } from '../services/adapters/auditAdapter'
import type {
  AuditorProcurementRecordSummary,
  ProcurementAuditDetailData,
  SharedAuditEventRecord,
} from '../types/audit'
import type { EscrowTransactionRecord } from '../types/transaction'
import type { VerificationRequirementRecord } from '../types/verification'
import { extractAuthErrorMessage } from '../utils/authErrors'
import { useAuth } from './useAuth'

export function useAuditEvents(tenderId?: string) {
  const [events, setEvents] = useState<SharedAuditEventRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const data = await auditAdapter.getAuditRecords(tenderId)
      setEvents(data)
    } catch (err) {
      setError(
        extractAuthErrorMessage(err, 'Unable to load audit records.'),
      )
    } finally {
      setIsLoading(false)
    }
  }, [tenderId])

  useEffect(() => {
    let active = true
    auditAdapter
      .getAuditRecords(tenderId)
      .then((data) => {
        if (active) setEvents(data)
      })
      .catch((err) => {
        if (active) {
          setError(
            extractAuthErrorMessage(err, 'Unable to load audit records.'),
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [tenderId])

  return { events, isLoading, error, reload }
}

export function useAuditorOverview() {
  const { activeOrganization } = useAuth()
  const orgName = activeOrganization?.organizationName
  const orgId = activeOrganization?.organizationId ?? null

  const [summaries, setSummaries] = useState<AuditorProcurementRecordSummary[]>(
    [],
  )
  const [events, setEvents] = useState<SharedAuditEventRecord[]>([])
  const [transactions, setTransactions] = useState<EscrowTransactionRecord[]>(
    [],
  )
  const [verifications, setVerifications] = useState<
    VerificationRequirementRecord[]
  >([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [sumData, evtData, txData, verData] = await Promise.all([
        auditAdapter.getAuditorProcurementSummaries(orgName),
        auditAdapter.getAuditRecords(),
        auditAdapter.getAuditorEscrowTransactions(),
        auditAdapter.getAuditorVerificationRecords(),
      ])
      setSummaries(sumData)
      setEvents(evtData)
      setTransactions(txData)
      setVerifications(verData)
    } catch (err) {
      setError(
        extractAuthErrorMessage(err, 'Unable to load auditor workspace.'),
      )
    } finally {
      setIsLoading(false)
    }
  }, [orgName])

  useEffect(() => {
    let active = true
    Promise.all([
      auditAdapter.getAuditorProcurementSummaries(orgName),
      auditAdapter.getAuditRecords(),
      auditAdapter.getAuditorEscrowTransactions(),
      auditAdapter.getAuditorVerificationRecords(),
    ])
      .then(([sumData, evtData, txData, verData]) => {
        if (!active) return
        setSummaries(sumData)
        setEvents(evtData)
        setTransactions(txData)
        setVerifications(verData)
      })
      .catch((err) => {
        if (active) {
          setError(
            extractAuthErrorMessage(err, 'Unable to load auditor workspace.'),
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [orgId, orgName])

  return {
    summaries,
    events,
    transactions,
    verifications,
    isLoading,
    error,
    pendingModulesNotice: isIntegrationMode()
      ? 'Authorized published tenders load via GET /tenders. Proposed auditor oversight endpoints (GET /auditor/tenders/{id}/records, GET /auditor/tenders/{id}/events) remain disabled behind VITE_ENABLE_AUDITOR_INTEGRATION=false until backend confirmation.'
      : null,
    reload,
  }
}

export function useProcurementAuditDetails(tenderId: string | undefined) {
  const { activeOrganization } = useAuth()
  const orgName = activeOrganization?.organizationName
  const [detail, setDetail] = useState<ProcurementAuditDetailData | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(tenderId))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!tenderId) return
    let active = true
    auditAdapter
      .getProcurementAuditDetails(tenderId, orgName)
      .then((data) => {
        if (active) setDetail(data)
      })
      .catch((err) => {
        if (active) {
          setError(
            extractAuthErrorMessage(
              err,
              'Unable to load procurement audit details.',
            ),
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [tenderId, orgName])

  return { detail, isLoading, error }
}
