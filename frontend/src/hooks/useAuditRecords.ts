import { useCallback, useEffect, useState } from 'react'
import {
  getAuditorEscrowTransactions,
  getAuditorProcurementSummaries,
  getAuditorVerificationRecords,
  getAuditRecords,
  getProcurementAuditDetails,
} from '../services/auditService'
import type {
  AuditorProcurementRecordSummary,
  ProcurementAuditDetailData,
  SharedAuditEventRecord,
} from '../types/audit'
import type { EscrowTransactionRecord } from '../types/transaction'
import type { VerificationRequirementRecord } from '../types/verification'

export function useAuditEvents(tenderId?: string) {
  const [events, setEvents] = useState<SharedAuditEventRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const data = await getAuditRecords(tenderId)
      setEvents(data)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load audit records.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [tenderId])

  useEffect(() => {
    let active = true
    getAuditRecords(tenderId)
      .then((data) => {
        if (active) setEvents(data)
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load audit records.',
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
        getAuditorProcurementSummaries(),
        getAuditRecords(),
        getAuditorEscrowTransactions(),
        getAuditorVerificationRecords(),
      ])
      setSummaries(sumData)
      setEvents(evtData)
      setTransactions(txData)
      setVerifications(verData)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load auditor workspace.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      getAuditorProcurementSummaries(),
      getAuditRecords(),
      getAuditorEscrowTransactions(),
      getAuditorVerificationRecords(),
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
            err instanceof Error
              ? err.message
              : 'Unable to load auditor workspace.',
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

  return {
    summaries,
    events,
    transactions,
    verifications,
    isLoading,
    error,
    reload,
  }
}

export function useProcurementAuditDetails(tenderId: string | undefined) {
  const [detail, setDetail] = useState<ProcurementAuditDetailData | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(tenderId))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!tenderId) return
    let active = true
    getProcurementAuditDetails(tenderId)
      .then((data) => {
        if (active) setDetail(data)
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load procurement audit details.',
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

  return { detail, isLoading, error }
}
