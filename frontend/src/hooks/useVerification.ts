import { useCallback, useEffect, useState } from 'react'
import { getAllQuotations } from '../services/quotationService'
import { getTenders } from '../services/tenderService'
import { verificationService } from '../services/verificationService'
import type { RequestVerificationInput } from '../services/verificationService'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import type { VerificationRequirementRecord } from '../types/verification'
import { useIntegrationMode } from './useIntegrationMode'

export function useVerification(filter?: {
  supplierId?: string
  tenderId?: string
  quotationId?: string
}) {
  const { isIntegrationMode } = useIntegrationMode()
  const [requirements, setRequirements] = useState<
    VerificationRequirementRecord[]
  >([])
  const [tenders, setTenders] = useState<Tender[]>([])
  const [quotations, setQuotations] = useState<QuotationRecord[]>([])
  const [isLoading, setIsLoading] = useState(!isIntegrationMode)
  const [isMutating, setIsMutating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const supplierId = filter?.supplierId
  const tenderId = filter?.tenderId
  const quotationId = filter?.quotationId

  const refresh = useCallback(async () => {
    if (isIntegrationMode) {
      setRequirements([])
      setTenders([])
      setQuotations([])
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    setError(null)
    try {
      const [verRes, tenderList, quotationList] = await Promise.all([
        verificationService.getVerificationRequirements({
          supplierId,
          tenderId,
          quotationId,
        }),
        getTenders(),
        getAllQuotations(),
      ])
      setRequirements(verRes.data)
      setTenders(tenderList)
      setQuotations(quotationList)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load verification records.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [isIntegrationMode, supplierId, tenderId, quotationId])

  useEffect(() => {
    if (isIntegrationMode) return
    let active = true
    Promise.all([
      verificationService.getVerificationRequirements({
        supplierId,
        tenderId,
        quotationId,
      }),
      getTenders(),
      getAllQuotations(),
    ])
      .then(([verRes, tenderList, quotationList]) => {
        if (!active) return
        setRequirements(verRes.data)
        setTenders(tenderList)
        setQuotations(quotationList)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load verification records.',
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
  }, [isIntegrationMode, supplierId, tenderId, quotationId])

  const submitVerificationRequest = useCallback(
    async (input: RequestVerificationInput) => {
      if (isIntegrationMode) {
        throw new Error(
          'Quotation-level Midnight credential proofs are unavailable in Integration Mode.',
        )
      }
      setIsMutating(true)
      setError(null)
      try {
        const res = await verificationService.requestVerification(input)
        await refresh()
        return res.data
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Verification request failed.'
        setError(msg)
        await refresh()
        throw err
      } finally {
        setIsMutating(false)
      }
    },
    [isIntegrationMode, refresh],
  )

  return {
    requirements: isIntegrationMode ? [] : requirements,
    tenders: isIntegrationMode ? [] : tenders,
    quotations: isIntegrationMode ? [] : quotations,
    isLoading: isIntegrationMode ? false : isLoading,
    isMutating: isIntegrationMode ? false : isMutating,
    error: isIntegrationMode ? null : error,
    refresh,
    submitVerificationRequest,
  }
}
