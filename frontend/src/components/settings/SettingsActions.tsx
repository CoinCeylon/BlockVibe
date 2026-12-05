import { AlertCircle, CheckCircle2, RotateCcw, Save } from 'lucide-react'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

interface SettingsActionsProps {
  isSaving: boolean
  statusMessage: string | null
  errorMessage?: string | null
  onSave: () => Promise<void>
  onReset: () => Promise<void>
}

export function SettingsActions({
  isSaving,
  statusMessage,
  errorMessage,
  onSave,
  onReset,
}: SettingsActionsProps) {
  const { isIntegrationMode } = useIntegrationMode()

  return (
    <Card padding="sm" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs">
          {errorMessage ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-red-600">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {errorMessage}
            </span>
          ) : statusMessage ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#059669]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {statusMessage}
            </span>
          ) : (
            <span className="text-[#64748B]">
              {isIntegrationMode
                ? 'Saves Full Name & Contact Phone via PATCH /auth/profile. Organization and workspace preferences await backend APIs.'
                : 'Preferences are stored locally in Demo Mode and do not replace backend configuration.'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            isLoading={isSaving}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void onReset()}
          >
            Reset Defaults
          </Button>
          <Button
            variant="primary"
            size="sm"
            isLoading={isSaving}
            leftIcon={<Save className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void onSave()}
          >
            {isIntegrationMode ? 'Save Profile' : 'Save Preferences'}
          </Button>
        </div>
      </div>
    </Card>
  )
}
