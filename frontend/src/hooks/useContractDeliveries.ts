import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { authSession } from '../services/api/authSession'
import { deliveryAdapter } from '../services/adapters/deliveryAdapter'
import type {
  BackendDeliverySummary,
  BackendInspectionSummary,
} from '../types/delivery'
import {
  formatDeliveryIntegrationError,
  hasActiveOrAcceptedDelivery,
  shouldRefreshDeliveryAfterError,
  type CreateDeliveryRequestInput,
  type InspectDeliveryRequestInput,
} from '../utils/deliveryIntegration'
import { useAuth } from './useAuth'
import { useIntegrationMode } from './useIntegrationMode'

export interface UseContractDeliveriesOptions {
  contractId?: string | null
  deliveryId?: string | null
  winningSupplierOrgId?: string | null
  contractBuyerOrgId?: string | null
}

interface ScopedDeliveryFetchState {
  scopeKey: string
  deliveries: BackendDeliverySummary[]
  inspection: BackendInspectionSummary | null
  error: string | null
}

export function useContractDeliveries(
  options: UseContractDeliveriesOptions = {},
) {
  const { user, activeOrganization } = useAuth()
  const { isIntegrationMode: integrationMode, featureFlags } =
    useIntegrationMode()

  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null
  const contractId = options.contractId?.trim() || null
  const explicitDeliveryId = options.deliveryId?.trim() || null

  const isDeliveryEndpointEnabled =
    integrationMode &&
    featureFlags.enableBackendApi &&
    featureFlags.enableDeliveryIntegration

  const canQueryDelivery =
    isDeliveryEndpointEnabled &&
    Boolean(contractId || explicitDeliveryId) &&
    Boolean(user) &&
    Boolean(activeOrgId)

  const currentScopeKey =
    canQueryDelivery
      ? `${activeOrgId ?? ''}:${contractId ?? ''}:${explicitDeliveryId ?? ''}`
      : null

  const [fetchState, setFetchState] = useState<ScopedDeliveryFetchState | null>(
    null,
  )
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string | null>(
    explicitDeliveryId,
  )
  const [isReloading, setIsReloading] = useState(false)
  const [isMutating, setIsMutating] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [deliveryNotice, setDeliveryNotice] = useState<{
    type: 'success' | 'warning'
    message: string
  } | null>(null)

  const submitInFlightRef = useRef(false)
  const inspectInFlightRef = useRef(false)

  useEffect(() => {
    const clearSessionState = () => {
      setFetchState(null)
      setSelectedDeliveryId(null)
      setIsReloading(false)
      setActionError(null)
      setDeliveryNotice(null)
      submitInFlightRef.current = false
      inspectInFlightRef.current = false
    }

    const unsubSession = authSession.subscribeSessionCleared(clearSessionState)
    const unsubOrg = authSession.subscribeOrganizationChanged(clearSessionState)
    return () => {
      unsubSession()
      unsubOrg()
    }
  }, [])

  const reload = useCallback(async () => {
    if (!canQueryDelivery || !currentScopeKey) {
      setFetchState(null)
      setIsReloading(false)
      return
    }

    setIsReloading(true)
    try {
      const deliveries = contractId
        ? await deliveryAdapter.listContractDeliveries(contractId, {
            role: activeRole,
            activeOrgId,
          })
        : []

      const targetDeliveryId =
        explicitDeliveryId ??
        selectedDeliveryId ??
        deliveries[0]?.deliveryId ??
        null

      const inspection = targetDeliveryId
        ? await deliveryAdapter.getDeliveryInspectionStatus(targetDeliveryId, {
            activeOrgId,
          })
        : null

      setFetchState({
        scopeKey: currentScopeKey,
        deliveries,
        inspection,
        error: null,
      })
    } catch (err) {
      setFetchState({
        scopeKey: currentScopeKey,
        deliveries: [],
        inspection: null,
        error: formatDeliveryIntegrationError(
          err,
          'Unable to retrieve contract deliveries or inspection record.',
        ),
      })
    } finally {
      setIsReloading(false)
    }
  }, [
    activeOrgId,
    activeRole,
    canQueryDelivery,
    contractId,
    currentScopeKey,
    explicitDeliveryId,
    selectedDeliveryId,
  ])

  useEffect(() => {
    if (!currentScopeKey) {
      return
    }

    const controller = new AbortController()
    let active = true

    ;(async () => {
      const deliveries = contractId
        ? await deliveryAdapter.listContractDeliveries(
            contractId,
            { role: activeRole, activeOrgId },
            controller.signal,
          )
        : []

      const targetDeliveryId =
        explicitDeliveryId ?? deliveries[0]?.deliveryId ?? null

      const inspection = targetDeliveryId
        ? await deliveryAdapter.getDeliveryInspectionStatus(
            targetDeliveryId,
            { activeOrgId },
            controller.signal,
          )
        : null

      if (!active) return
      setFetchState({
        scopeKey: currentScopeKey,
        deliveries,
        inspection,
        error: null,
      })
    })().catch((err: unknown) => {
      if (!active || controller.signal.aborted) return
      setFetchState({
        scopeKey: currentScopeKey,
        deliveries: [],
        inspection: null,
        error: formatDeliveryIntegrationError(
          err,
          'Unable to retrieve contract deliveries or inspection record.',
        ),
      })
    })

    return () => {
      active = false
      controller.abort()
    }
  }, [
    activeOrgId,
    activeRole,
    contractId,
    currentScopeKey,
    explicitDeliveryId,
  ])

  const loadInspectionForDelivery = useCallback(
    async (deliveryId: string) => {
      setSelectedDeliveryId(deliveryId)
      if (!canQueryDelivery || !currentScopeKey) return
      setIsReloading(true)
      try {
        const inspection = await deliveryAdapter.getDeliveryInspectionStatus(
          deliveryId,
          { activeOrgId },
        )
        setFetchState((prev) => ({
          scopeKey: currentScopeKey,
          deliveries:
            prev?.scopeKey === currentScopeKey ? prev.deliveries : [],
          inspection,
          error: null,
        }))
      } catch (err) {
        setActionError(
          formatDeliveryIntegrationError(
            err,
            'Unable to load delivery inspection status.',
          ),
        )
      } finally {
        setIsReloading(false)
      }
    },
    [activeOrgId, canQueryDelivery, currentScopeKey],
  )

  const deliveries = useMemo(
    () =>
      integrationMode &&
      currentScopeKey &&
      fetchState?.scopeKey === currentScopeKey
        ? fetchState.deliveries
        : [],
    [currentScopeKey, fetchState, integrationMode],
  )

  const submitDelivery = useCallback(
    async (input: CreateDeliveryRequestInput): Promise<boolean> => {
      if (
        !integrationMode ||
        !canQueryDelivery ||
        !contractId ||
        !currentScopeKey ||
        submitInFlightRef.current ||
        isMutating
      ) {
        return false
      }

      if (hasActiveOrAcceptedDelivery(deliveries)) {
        setActionError(
          'Duplicate delivery submission prevented: an active or accepted delivery already exists for this contract.',
        )
        return false
      }

      submitInFlightRef.current = true
      setActionError(null)
      setDeliveryNotice(null)
      setIsMutating(true)

      try {
        const created = await deliveryAdapter.submitContractDeliveryOperation(
          contractId,
          {
            ...input,
            role: activeRole,
            activeOrgId,
            winningSupplierOrgId: options.winningSupplierOrgId,
          },
        )
        setSelectedDeliveryId(created.deliveryId)
        setFetchState((prev) => ({
          scopeKey: currentScopeKey,
          deliveries: [
            created,
            ...(prev?.scopeKey === currentScopeKey ? prev.deliveries : []),
          ],
          inspection: null,
          error: null,
        }))
        setDeliveryNotice({
          type: 'success',
          message: `Complete delivery ${created.deliveryReference} submitted (status: ${created.status}). Awaiting authorized buyer inspection.`,
        })
        return true
      } catch (err) {
        setActionError(
          formatDeliveryIntegrationError(
            err,
            'Unable to submit complete contract delivery.',
          ),
        )
        if (shouldRefreshDeliveryAfterError(err)) {
          await reload()
        }
        return false
      } finally {
        submitInFlightRef.current = false
        setIsMutating(false)
      }
    },
    [
      activeOrgId,
      activeRole,
      canQueryDelivery,
      contractId,
      currentScopeKey,
      deliveries,
      integrationMode,
      isMutating,
      options.winningSupplierOrgId,
      reload,
    ],
  )

  const submitInspection = useCallback(
    async (
      deliveryId: string,
      input: InspectDeliveryRequestInput,
    ): Promise<boolean> => {
      if (
        !integrationMode ||
        !canQueryDelivery ||
        !currentScopeKey ||
        inspectInFlightRef.current ||
        isMutating
      ) {
        return false
      }

      inspectInFlightRef.current = true
      setActionError(null)
      setDeliveryNotice(null)
      setIsMutating(true)

      try {
        const result = await deliveryAdapter.inspectDeliveryOperation(
          deliveryId,
          {
            ...input,
            role: activeRole,
            activeOrgId,
            contractBuyerOrgId: options.contractBuyerOrgId,
          },
        )
        setFetchState((prev) => ({
          scopeKey: currentScopeKey,
          deliveries:
            prev?.scopeKey === currentScopeKey
              ? prev.deliveries.map((d) =>
                  d.deliveryId === deliveryId
                    ? {
                        ...d,
                        status: result.status,
                        contractStatus: result.contractStatus,
                        escrowReleaseEligible: result.escrowReleaseEligible,
                        canInspect: false,
                      }
                    : d,
                )
              : [],
          inspection: result,
          error: null,
        }))
        setDeliveryNotice({
          type: result.status === 'accepted' ? 'success' : 'warning',
          message:
            result.status === 'accepted'
              ? `Delivery accepted (escrow_release_eligible=${String(result.escrowReleaseEligible)}). Escrow funds are NOT automatically released—explicit buyer escrow authorization is still required.`
              : 'Delivery rejected with explanatory notes. Resubmission requires a new supplier delivery.',
        })
        return true
      } catch (err) {
        setActionError(
          formatDeliveryIntegrationError(
            err,
            'Unable to record delivery inspection.',
          ),
        )
        if (shouldRefreshDeliveryAfterError(err)) {
          await reload()
        }
        return false
      } finally {
        inspectInFlightRef.current = false
        setIsMutating(false)
      }
    },
    [
      activeOrgId,
      activeRole,
      canQueryDelivery,
      currentScopeKey,
      integrationMode,
      isMutating,
      options.contractBuyerOrgId,
      reload,
    ],
  )

  const inspection =
    integrationMode && currentScopeKey && fetchState?.scopeKey === currentScopeKey
      ? fetchState.inspection
      : null
  const statusError =
    integrationMode && currentScopeKey && fetchState?.scopeKey === currentScopeKey
      ? fetchState.error
      : null
  const isLoadingStatus = Boolean(
    integrationMode &&
      currentScopeKey &&
      (isReloading || fetchState?.scopeKey !== currentScopeKey),
  )

  return {
    deliveries,
    inspection,
    selectedDeliveryId:
      selectedDeliveryId ?? explicitDeliveryId ?? deliveries[0]?.deliveryId ?? null,
    isDeliveryEndpointEnabled,
    isIntegrationDeliveryDisabled:
      integrationMode && !isDeliveryEndpointEnabled,
    hasActiveOrAcceptedDelivery: hasActiveOrAcceptedDelivery(deliveries),
    isLoadingStatus,
    statusError,
    isMutating,
    actionError,
    deliveryNotice,
    reload,
    loadInspectionForDelivery,
    submitDelivery,
    submitInspection,
  }
}
