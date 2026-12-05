import { useCallback, useEffect, useState } from 'react'
import {
  getBuyerDeliveries,
  getDeliveryById,
  getSupplierDeliveries,
  getSupplierDeliveryById,
} from '../services/deliveryService'
import type { DeliveryRecord } from '../types/delivery'
import type { EscrowRecord } from '../types/escrow'
import { useAuth } from './useAuth'

export function useBuyerDeliveries() {
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const data = await getBuyerDeliveries()
      setDeliveries(data)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load deliveries.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    getBuyerDeliveries()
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
  }, [])

  return { deliveries, isLoading, error, reload }
}

export function useSupplierDeliveries() {
  const { user } = useAuth()
  const supplierId = user?.id
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(supplierId))
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!supplierId) return
    setIsLoading(true)
    setError(null)
    try {
      const data = await getSupplierDeliveries(supplierId)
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
  }, [supplierId])

  useEffect(() => {
    if (!supplierId) return
    let active = true
    getSupplierDeliveries(supplierId)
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
  }, [supplierId])

  return { deliveries, isLoading, error, reload }
}

export function useBuyerDeliveryDetails(deliveryId: string | undefined) {
  const [delivery, setDelivery] = useState<DeliveryRecord | null>(null)
  const [escrow, setEscrow] = useState<EscrowRecord | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(deliveryId))
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!deliveryId) return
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
  }, [deliveryId])

  useEffect(() => {
    if (!deliveryId) return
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
  }, [deliveryId])

  return { delivery, escrow, isLoading, error, reload }
}

export function useSupplierDeliveryDetails(deliveryId: string | undefined) {
  const { user } = useAuth()
  const supplierId = user?.id
  const [delivery, setDelivery] = useState<DeliveryRecord | null>(null)
  const [escrow, setEscrow] = useState<EscrowRecord | null>(null)
  const [accessDenied, setAccessDenied] = useState<boolean>(false)
  const [isLoading, setIsLoading] = useState<boolean>(
    Boolean(deliveryId && supplierId),
  )
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!deliveryId || !supplierId) return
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
  }, [deliveryId, supplierId])

  useEffect(() => {
    if (!deliveryId || !supplierId) return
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
  }, [deliveryId, supplierId])

  return { delivery, escrow, accessDenied, isLoading, error, reload }
}
