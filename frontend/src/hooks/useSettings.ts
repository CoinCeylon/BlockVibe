import { useCallback, useMemo, useState, type SetStateAction } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import {
  loadWorkspaceSettings,
  resetWorkspaceSettings,
  saveWorkspaceSettings,
} from '../services/settingsService'
import type { UserRole } from '../types/common'
import type { UserSettingsBundle } from '../types/settings'
import { extractAuthErrorMessage } from '../utils/authErrors'
import { mapProfileUpdateRequest } from '../utils/authMappers'
import { useAuth } from './useAuth'

export function useSettings(role: UserRole) {
  const { user, updateProfile } = useAuth()
  const scopeKey = useMemo(
    () =>
      isIntegrationMode()
        ? `${role}:${user?.id ?? 'anon'}:${user?.fullName ?? ''}:${user?.phone ?? ''}:${user?.organizationId ?? ''}`
        : `${role}:${user?.id ?? 'demo'}`,
    [
      role,
      user?.id,
      user?.fullName,
      user?.phone,
      user?.organizationId,
    ],
  )

  const [overrideState, setOverrideState] = useState<{
    scopeKey: string
    bundle: UserSettingsBundle
  } | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const settings = useMemo<UserSettingsBundle>(() => {
    if (overrideState && overrideState.scopeKey === scopeKey) {
      return overrideState.bundle
    }
    return loadWorkspaceSettings(role, user)
  }, [overrideState, scopeKey, role, user])

  const setSettings = useCallback(
    (updater: SetStateAction<UserSettingsBundle>) => {
      setOverrideState((prev) => {
        const base =
          prev && prev.scopeKey === scopeKey
            ? prev.bundle
            : loadWorkspaceSettings(role, user)
        const nextBundle =
          typeof updater === 'function' ? updater(base) : updater
        return { scopeKey, bundle: nextBundle }
      })
    },
    [scopeKey, role, user],
  )

  const save = useCallback(async () => {
    setIsSaving(true)
    setStatusMessage(null)
    setErrorMessage(null)
    try {
      if (isIntegrationMode()) {
        const payload = mapProfileUpdateRequest({
          fullName: settings.account.fullName,
          phone: settings.account.phone,
        })
        const updatedUser = await updateProfile(payload)
        const nextScopeKey = `${role}:${updatedUser.id}:${updatedUser.fullName}:${updatedUser.phone}:${updatedUser.organizationId ?? ''}`
        setOverrideState({
          scopeKey: nextScopeKey,
          bundle: loadWorkspaceSettings(role, updatedUser),
        })
        setStatusMessage(
          'Profile name & phone synced via PATCH /auth/profile. Organization and workspace preferences await backend APIs.',
        )
        return
      }

      const saved = await saveWorkspaceSettings(settings)
      setOverrideState({ scopeKey, bundle: saved })
      setStatusMessage('Workspace preferences saved cleanly for this session.')
    } catch (error) {
      setErrorMessage(
        extractAuthErrorMessage(
          error,
          'Unable to save profile changes. Please review your input.',
        ),
      )
    } finally {
      setIsSaving(false)
    }
  }, [role, scopeKey, settings, updateProfile])

  const reset = useCallback(async () => {
    setIsSaving(true)
    setStatusMessage(null)
    setErrorMessage(null)
    try {
      const defaults = await resetWorkspaceSettings(role, user)
      setOverrideState({ scopeKey, bundle: defaults })
      setStatusMessage(
        isIntegrationMode()
          ? 'Form fields restored from your current authenticated profile.'
          : 'Workspace preferences restored to defaults.',
      )
    } finally {
      setIsSaving(false)
    }
  }, [role, scopeKey, user])

  return {
    settings,
    setSettings,
    isSaving,
    statusMessage,
    errorMessage,
    save,
    reset,
  }
}
