import { useCallback, useEffect, useState } from 'react'
import { deliveryAdapter } from '../services/adapters/deliveryAdapter'
import {
  getDeliveryById,
  getSupplierDeliveryById,
} from '../services/deliveryService'
import type { DeliveryRecord } from '../types/delivery'
import type { EscrowRecord } from '../types/escrow'
import { useAuth } from './useAuth'
import { useIntegrationMode } from './useIntegrationMode'

export function useBuyerDeliveries() {
  const { isIntegrationMode } = useIntegrationMode()
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(!isIntegrationMode)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (isIntegrationMode) {
      setDeliveries([])
      setError(null)
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    setError(null)
    try {
      const data = await deliveryAdapter.getBuyerDeliveries()
      setDeliveries(data)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load deliveries.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [isIntegrationMode])

  useEffect(() => {
    if (isIntegrationMode) return
    let active = true
    deliveryAdapter
      .getBuyerDeliveries()
      .then((data) => {
        if (active) setDeliveries(data)
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load deliveries.',
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [isIntegrationMode])

  return {
    deliveries: isIntegrationMode ? [] : deliveries,
    isLoading: isIntegrationMode ? false : isLoading,
    error: isIntegrationMode ? null : error,
    reload,
  }
}

export function useSupplierDeliveries() {
  const { user } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const supplierId = user?.id
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(
    !isIntegrationMode && Boolean(supplierId),
  )
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (isIntegrationMode || !supplierId) {
      setDeliveries([])
      setIsLoading(false)
      return
    }
    setIsLoading(true)
    setError(null)
    try {
      const data = await deliveryAdapter.getSupplierDeliveries(supplierId)
      setDeliveries(data)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load supplier deliveries.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [isIntegrationMode, supplierId])

  useEffect(() => {
    if (isIntegrationMode || !supplierId) return
    let active = true
    deliveryAdapter
      .getSupplierDeliveries(supplierId)
      .then((data) => {
        if (active) setDeliveries(data)
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load supplier deliveries.',
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [isIntegrationMode, supplierId])

  return {
    deliveries: isIntegrationMode ? [] : deliveries,
    isLoading: isIntegrationMode ? false : isLoading,
    error: isIntegrationMode ? null : error,
    reload,
  }
}

export function useBuyerDeliveryDetails(deliveryId: string | undefined) {
  const { isIntegrationMode } = useIntegrationMode()
  const [delivery, setDelivery] = useState<DeliveryRecord | null>(null)
  const [escrow, setEscrow] = useState<EscrowRecord | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(
    !isIntegrationMode && Boolean(deliveryId),
  )
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (isIntegrationMode || !deliveryId) return
    setIsLoading(true)
    setError(null)
    try {
      const res = await getDeliveryById(deliveryId)
      setDelivery(res.delivery)
      setEscrow(res.escrow)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load delivery details.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [deliveryId, isIntegrationMode])

  useEffect(() => {
    if (isIntegrationMode || !deliveryId) return
    let active = true
    getDeliveryById(deliveryId)
      .then((res) => {
        if (!active) return
        setDelivery(res.delivery)
        setEscrow(res.escrow)
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load delivery details.',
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

  return {
    delivery: isIntegrationMode ? null : delivery,
    escrow: isIntegrationMode ? null : escrow,
    isLoading: isIntegrationMode ? false : isLoading,
    error: isIntegrationMode ? null : error,
    reload,
  }
}

export function useSupplierDeliveryDetails(deliveryId: string | undefined) {
  const { user } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const supplierId = user?.id
  const [delivery, setDelivery] = useState<DeliveryRecord | null>(null)
  const [escrow, setEscrow] = useState<EscrowRecord | null>(null)
  const [accessDenied, setAccessDenied] = useState<boolean>(false)
  const [isLoading, setIsLoading] = useState<boolean>(
    !isIntegrationMode && Boolean(deliveryId && supplierId),
  )
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (isIntegrationMode || !deliveryId || !supplierId) return
    setIsLoading(true)
    setError(null)
    try {
      const res = await getSupplierDeliveryById(deliveryId, supplierId)
      setDelivery(res.delivery)
      setEscrow(res.escrow)
      setAccessDenied(res.accessDenied)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load supplier delivery details.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [deliveryId, isIntegrationMode, supplierId])

  useEffect(() => {
    if (isIntegrationMode || !deliveryId || !supplierId) return
    let active = true
    getSupplierDeliveryById(deliveryId, supplierId)
      .then((res) => {
        if (!active) return
        setDelivery(res.delivery)
        setEscrow(res.escrow)
        setAccessDenied(res.accessDenied)
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load supplier delivery details.',
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [deliveryId, isIntegrationMode, supplierId])

  return {
    delivery: isIntegrationMode ? null : delivery,
    escrow: isIntegrationMode ? null : escrow,
    accessDenied: isIntegrationMode ? false : accessDenied,
    isLoading: isIntegrationMode ? false : isLoading,
    error: isIntegrationMode ? null : error,
    reload,
  }
}
