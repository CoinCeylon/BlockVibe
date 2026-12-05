import { useCallback, useState } from 'react'
import { extractAuthErrorMessage } from '../utils/authErrors'
import { useAuth } from './useAuth'

export function useOrganizationContext() {
  const { activeOrganization, memberships, selectOrganization } = useAuth()
  const [isSwitching, setIsSwitching] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const switchOrganization = useCallback(
    async (organizationId: string) => {
      if (organizationId === activeOrganization?.organizationId) {
        return activeOrganization
      }
      setIsSwitching(true)
      setError(null)
      try {
        return await selectOrganization(organizationId)
      } catch (err) {
        setError(
          extractAuthErrorMessage(
            err,
            'Unable to verify organization context.',
          ),
        )
        throw err
      } finally {
        setIsSwitching(false)
      }
    },
    [activeOrganization, selectOrganization],
  )

  return {
    activeOrganization,
    memberships,
    activeOrganizationId: activeOrganization?.organizationId ?? null,
    isSwitching,
    error,
    switchOrganization,
  }
}
