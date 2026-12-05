import { BookOpen } from 'lucide-react'
import { useState } from 'react'
import { DemoWalkthroughModal } from '../../components/common/DemoWalkthroughModal'
import { ServiceStatusIndicator } from '../../components/integration/ServiceStatusIndicator'
import { DashboardLayout } from '../../components/layout'
import { AccountSettings } from '../../components/settings/AccountSettings'
import { NotificationPreferences } from '../../components/settings/NotificationPreferences'
import { OrganizationSettings } from '../../components/settings/OrganizationSettings'
import { ReportPreferences } from '../../components/settings/ReportPreferences'
import { SettingsActions } from '../../components/settings/SettingsActions'
import { SettingsLayout } from '../../components/settings/SettingsLayout'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { useSettings } from '../../hooks/useSettings'

export function SettingsPage() {
  const { user } = useAuth()
  const { isDemoMode } = useIntegrationMode()
  const { settings, setSettings, isSaving, statusMessage, errorMessage, save, reset } =
    useSettings('auditor')
  const [guideOpen, setGuideOpen] = useState(false)

  return (
    <DashboardLayout
      title="Auditor Settings"
      subtitle="Manage oversight identity, audit report formatting defaults, and module status checks."
      breadcrumbs={[
        { label: 'Auditor Portal', href: ROUTES.AUDITOR_DASHBOARD },
        { label: 'Settings' },
      ]}
    >
      <SettingsLayout>
        <AccountSettings
          values={settings.account}
          email={user?.email ?? 'auditor@fairtender.demo'}
          onChange={(account) => setSettings((prev) => ({ ...prev, account }))}
        />

        <OrganizationSettings
          values={settings.organization}
          onChange={(organization) =>
            setSettings((prev) => ({ ...prev, organization }))
          }
        />

        <ReportPreferences
          values={settings.reports}
          onChange={(reports) => setSettings((prev) => ({ ...prev, reports }))}
        />

        <NotificationPreferences
          values={settings.notifications}
          onChange={(notifications) =>
            setSettings((prev) => ({ ...prev, notifications }))
          }
        />

        <SettingsActions
          isSaving={isSaving}
          statusMessage={statusMessage}
          errorMessage={errorMessage}
          onSave={save}
          onReset={reset}
        />

        <ServiceStatusIndicator />

        {isDemoMode ? (
          <Card padding="md" className="border-[#E2E8F0] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Competition Demo Walkthrough &amp; Store Reset
                </h3>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Review the 15-step showcase flow or reset synthetic demo
                  records.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                leftIcon={
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                }
                onClick={() => setGuideOpen(true)}
              >
                Open Demo Guide &amp; Reset
              </Button>
            </div>
          </Card>
        ) : null}
      </SettingsLayout>

      <DemoWalkthroughModal
        isOpen={guideOpen}
        onClose={() => setGuideOpen(false)}
      />
    </DashboardLayout>
  )
}
