import { useCallback, useState } from 'react'
import {
  loadWorkspaceSettings,
  resetWorkspaceSettings,
  saveWorkspaceSettings,
} from '../services/settingsService'
import type { UserRole } from '../types/common'
import type { UserSettingsBundle } from '../types/settings'
import { useAuth } from './useAuth'

export function useSettings(role: UserRole) {
  const { user } = useAuth()
  const [settings, setSettings] = useState<UserSettingsBundle>(() =>
    loadWorkspaceSettings(role, user),
  )
  const [isSaving, setIsSaving] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const save = useCallback(async () => {
    setIsSaving(true)
    setStatusMessage(null)
    try {
      const saved = await saveWorkspaceSettings(settings)
      setSettings(saved)
      setStatusMessage('Workspace preferences saved cleanly for this session.')
    } finally {
      setIsSaving(false)
    }
  }, [settings])

  const reset = useCallback(async () => {
    setIsSaving(true)
    setStatusMessage(null)
    try {
      const defaults = await resetWorkspaceSettings(role, user)
      setSettings(defaults)
      setStatusMessage('Workspace preferences restored to defaults.')
    } finally {
      setIsSaving(false)
    }
  }, [role, user])

  return {
    settings,
    setSettings,
    isSaving,
    statusMessage,
    save,
    reset,
  }
}
