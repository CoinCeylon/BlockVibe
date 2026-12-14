import { useCallback, useEffect, useState } from 'react'
import { getDeliveryById } from '../services/deliveryService'
import {
  acceptDelivery,
  completeInspection,
  getInspectionForDelivery,
  rejectDelivery,
  requestCorrection,
  startInspection,
  updateInspectionFlagsAndSummary,
  updateInspectionResult,
} from '../services/inspectionService'
import type { DeliveryRecord } from '../types/delivery'
import type { EscrowRecord } from '../types/escrow'
import type {
  DeliveryInspectionRecord,
  InspectionCheckKey,
  InspectionCheckStatus,
  InspectionFindingFlag,
} from '../types/inspection'
import { useAuth } from './useAuth'
import { useIntegrationMode } from './useIntegrationMode'

export function useDeliveryInspection(deliveryId: string | undefined) {
  const { user } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const inspectorName = user?.fullName || 'Nadia Perera'

  const [delivery, setDelivery] = useState<DeliveryRecord | null>(null)
  const [escrow, setEscrow] = useState<EscrowRecord | null>(null)
  const [inspection, setInspection] =
    useState<DeliveryInspectionRecord | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(
    !isIntegrationMode && Boolean(deliveryId),
  )
  const [isMutating, setIsMutating] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (isIntegrationMode || !deliveryId) return
    setIsLoading(true)
    setError(null)
    try {
      const [delRes, insp] = await Promise.all([
        getDeliveryById(deliveryId),
        getInspectionForDelivery(deliveryId),
      ])
      setDelivery(delRes.delivery)
      setEscrow(delRes.escrow)
      setInspection(insp)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load inspection data.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [deliveryId, isIntegrationMode])

  useEffect(() => {
    if (isIntegrationMode || !deliveryId) return
    let active = true
    Promise.all([
      getDeliveryById(deliveryId),
      getInspectionForDelivery(deliveryId),
    ])
      .then(([delRes, insp]) => {
        if (!active) return
        setDelivery(delRes.delivery)
        setEscrow(delRes.escrow)
        setInspection(insp)
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load inspection data.',
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [deliveryId, isIntegrationMode])

  const beginInspection = useCallback(async () => {
    if (isIntegrationMode || !deliveryId) return null
    setIsMutating(true)
    setError(null)
    try {
      const res = await startInspection(deliveryId, inspectorName)
      setDelivery(res.delivery)
      setInspection(res.inspection)
      return res.inspection
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to start inspection.',
      )
      return null
    } finally {
      setIsMutating(false)
    }
  }, [deliveryId, inspectorName, isIntegrationMode])

  const updateCheck = useCallback(
    async (
      checkKey: InspectionCheckKey,
      status: InspectionCheckStatus,
      notes: string,
    ) => {
      if (isIntegrationMode || !deliveryId) return null
      setError(null)
      try {
        const next = await updateInspectionResult({
          deliveryId,
          checkKey,
          status,
          notes,
          inspectorName,
        })
        setInspection(next)
        return next
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to update inspection item.',
        )
        return null
      }
    },
    [deliveryId, inspectorName, isIntegrationMode],
  )

  const saveFindings = useCallback(
    async (
      flags: InspectionFindingFlag[],
      overallSummary: string,
      clarificationNote: string | null,
    ) => {
      if (isIntegrationMode || !deliveryId) return null
      setError(null)
      try {
        const next = await updateInspectionFlagsAndSummary({
          deliveryId,
          flags,
          overallSummary,
          clarificationNote,
        })
        setInspection(next)
        return next
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to save inspection notes.',
        )
        return null
      }
    },
    [deliveryId, isIntegrationMode],
  )

  const finalizeChecklist = useCallback(async () => {
    if (isIntegrationMode || !deliveryId) return null
    setIsMutating(true)
    setError(null)
    try {
      const next = await completeInspection(deliveryId, inspectorName)
      setInspection(next)
      return next
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to complete inspection.',
      )
      return null
    } finally {
      setIsMutating(false)
    }
  }, [deliveryId, inspectorName, isIntegrationMode])

  const confirmAcceptance = useCallback(
    async (acceptanceSummary: string) => {
      if (isIntegrationMode || !deliveryId) return null
      setIsMutating(true)
      setError(null)
      try {
        const res = await acceptDelivery({
          deliveryId,
          acceptanceSummary,
          buyerName: inspectorName,
        })
        setDelivery(res.delivery)
        if (res.escrow) setEscrow(res.escrow)
        await reload()
        return res
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to accept delivery.',
        )
        return null
      } finally {
        setIsMutating(false)
      }
    },
    [deliveryId, inspectorName, isIntegrationMode, reload],
  )

  const confirmRejection = useCallback(
    async (
      reason: string,
      correctiveActionRequest: string,
      mode: 'Rejected' | 'Correction Required',
    ) => {
      if (isIntegrationMode || !deliveryId) return null
      setIsMutating(true)
      setError(null)
      try {
        const next =
          mode === 'Correction Required'
            ? await requestCorrection({
                deliveryId,
                reason,
                correctiveActionRequest,
                buyerName: inspectorName,
              })
            : await rejectDelivery({
                deliveryId,
                reason,
                correctiveActionRequest,
                buyerName: inspectorName,
              })
        setDelivery(next)
        await reload()
        return next
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to reject delivery.',
        )
        return null
      } finally {
        setIsMutating(false)
      }
    },
    [deliveryId, inspectorName, isIntegrationMode, reload],
  )

  return {
    delivery: isIntegrationMode ? null : delivery,
    escrow: isIntegrationMode ? null : escrow,
    inspection: isIntegrationMode ? null : inspection,
    isLoading: isIntegrationMode ? false : isLoading,
    isMutating: isIntegrationMode ? false : isMutating,
    error: isIntegrationMode ? null : error,
    reload,
    beginInspection,
    updateCheck,
    saveFindings,
    finalizeChecklist,
    confirmAcceptance,
    confirmRejection,
  }
}
