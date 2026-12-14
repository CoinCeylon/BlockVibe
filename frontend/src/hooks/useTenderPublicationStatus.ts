import { useCallback, useEffect, useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { tenderAdapter } from '../services/adapters/tenderAdapter'
import { isAppApiError } from '../services/api/apiErrors'
import { authSession } from '../services/api/authSession'
import type { Tender, TenderPublicationStatus } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import { getTenderPublishEligibility } from '../utils/tenderMappers'
import { useAuth } from './useAuth'

export function shouldRefreshPublicationAfterError(error: unknown): boolean {
  if (!isAppApiError(error)) return false
  return (
    error.details.code === 'TIMEOUT' ||
    error.details.statusCode === 409 ||
    error.details.statusCode === 503
  )
}

export function useTenderPublicationStatus(
  tenderId?: string,
  tender?: Tender | null,
) {
  const { user, activeOrganization } = useAuth()
  const integrationMode = isIntegrationMode()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const canFetchBuyerPublication =
    integrationMode &&
    Boolean(tenderId) &&
    Boolean(user) &&
    activeRole === 'buyer' &&
    Boolean(activeOrgId)

  const [publicationStatus, setPublicationStatus] =
    useState<TenderPublicationStatus | null>(null)
  const [isLoading, setIsLoading] = useState(canFetchBuyerPublication)
  const [error, setError] = useState<string | null>(null)

  const [isPublishing, setIsPublishing] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)
  const [publishNotice, setPublishNotice] = useState<{
    type: 'success' | 'warning'
    message: string
  } | null>(null)

  useEffect(() => {
    const clear = () => {
      setPublicationStatus(null)
      setError(null)
      setIsPublishing(false)
      setPublishError(null)
      setPublishNotice(null)
    }

    const unsubSession = authSession.subscribeSessionCleared(clear)
    const unsubOrg = authSession.subscribeOrganizationChanged(() => {
      clear()
    })

    return () => {
      unsubSession()
      unsubOrg()
    }
  }, [])

  const reload = useCallback(async (): Promise<TenderPublicationStatus | null> => {
    if (!canFetchBuyerPublication || !tenderId) {
      setPublicationStatus(null)
      setIsLoading(false)
      return null
    }

    setIsLoading(true)
    setError(null)
    try {
      const status = await tenderAdapter.getTenderPublicationStatus(tenderId, {
        role: activeRole,
      })
      setPublicationStatus(status)
      return status
    } catch (err) {
      setPublicationStatus(null)
      setError(
        extractAuthErrorMessage(
          err,
          'Unable to retrieve tender publication status.',
        ),
      )
      return null
    } finally {
      setIsLoading(false)
    }
  }, [activeRole, canFetchBuyerPublication, tenderId])

  useEffect(() => {
    if (!canFetchBuyerPublication || !tenderId) {
      return
    }

    const controller = new AbortController()
    let active = true

    tenderAdapter
      .getTenderPublicationStatus(
        tenderId,
        { role: activeRole },
        controller.signal,
      )
      .then((status) => {
        if (!active) return
        setPublicationStatus(status)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        setPublicationStatus(null)
        setError(
          extractAuthErrorMessage(
            err,
            'Unable to retrieve tender publication status.',
          ),
        )
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [activeOrgId, activeRole, canFetchBuyerPublication, tenderId])

  const publishEligibility = getTenderPublishEligibility({
    tender,
    publicationStatus,
    isLoadingStatus: isLoading,
    activeRole,
    activeOrganizationId: activeOrgId,
  })

  const publishTender = useCallback(
    async (options: {
      onPublished?: () => Promise<void> | void
      onAfterStatusRefresh?: () => Promise<void> | void
    } = {}): Promise<TenderPublicationStatus | null> => {
      if (!canFetchBuyerPublication || !tenderId || isPublishing) {
        return null
      }

      if (!publishEligibility.canPublish || !publicationStatus) {
        setPublishError(
          publishEligibility.reason ??
            'Tender is not eligible for publication in its current state.',
        )
        return null
      }

      setIsPublishing(true)
      setPublishError(null)
      setPublishNotice(null)

      try {
        const result = await tenderAdapter.publishTenderOperation(
          tenderId,
          publicationStatus.ruleVersion,
          { role: activeRole },
        )
        setPublicationStatus(result)

        if (result.publicationState === 'PUBLISHED') {
          setPublishNotice({
            type: 'success',
            message:
              'Tender successfully published and anchored on Cardano Preprod.',
          })
          await options.onPublished?.()
        } else {
          setPublishNotice({
            type: 'warning',
            message: `Publication returned state "${result.publicationState}". Verify anchor progress or reconciliation state before taking further action.`,
          })
        }
        return result
      } catch (err) {
        setPublishError(
          extractAuthErrorMessage(
            err,
            'Unable to complete tender publication request.',
          ),
        )

        if (shouldRefreshPublicationAfterError(err)) {
          await reload()
          await options.onAfterStatusRefresh?.()
        }
        return null
      } finally {
        setIsPublishing(false)
      }
    },
    [
      activeRole,
      canFetchBuyerPublication,
      isPublishing,
      publicationStatus,
      publishEligibility.canPublish,
      publishEligibility.reason,
      reload,
      tenderId,
    ],
  )

  return {
    publicationStatus,
    publishEligibility,
    isLoading,
    error,
    isPublishing,
    publishError,
    publishNotice,
    isAvailableInCurrentMode: canFetchBuyerPublication,
    reload,
    publishTender,
  }
}
