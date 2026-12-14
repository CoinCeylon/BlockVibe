import { CheckCircle2, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ServiceUnavailable } from '../../components/integration/ServiceUnavailable'
import { DashboardLayout } from '../../components/layout'
import { CredentialOverview } from '../../components/supplier/profile/CredentialOverview'
import { OrganizationDetailsForm } from '../../components/supplier/profile/OrganizationDetailsForm'
import { ProfileCompletion } from '../../components/supplier/profile/ProfileCompletion'
import { SupplierCategoriesForm } from '../../components/supplier/profile/SupplierCategoriesForm'
import { Button, Card, Spinner } from '../../components/ui'
import { ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import {
  getSupplierProfile,
  updateSupplierProfile,
} from '../../services/supplierService'
import type { SupplierProfile } from '../../types/supplier'

export function SupplierProfilePage() {
  const { user } = useAuth()
  const [profile, setProfile] = useState<SupplierProfile | null>(null)
  const [isLoading, setIsLoading] = useState(Boolean(user))
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)

  useEffect(() => {
    if (!user) return
    let active = true
    getSupplierProfile(user)
      .then((loaded) => {
        if (active) {
          setLoadError(null)
          setProfile(loaded)
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Supplier procurement profile service is unavailable.',
          )
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [user])

  const handleSave = async () => {
    if (!profile) return
    setIsSaving(true)
    setSaveSuccess(false)
    try {
      const saved = await updateSupplierProfile(profile)
      setProfile(saved)
      setSaveSuccess(true)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <DashboardLayout
      title="Supplier Profile"
      subtitle="Manage synthetic supplier organization details, product categories and self-declared credentials."
      breadcrumbs={[
        { label: 'Supplier Portal', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'Supplier Profile' },
      ]}
      actions={
        profile && (
          <Button
            variant="primary"
            size="md"
            isLoading={isSaving}
            onClick={() => void handleSave()}
            leftIcon={<Save className="h-4 w-4" aria-hidden="true" />}
          >
            Save Profile
          </Button>
        )
      }
    >
      {isLoading ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Spinner size="lg" label="Loading supplier profile" />
            <p className="text-sm text-[#64748B]">
              Loading supplier organization profile...
            </p>
          </div>
        </Card>
      ) : loadError || !profile ? (
        <div className="space-y-4">
          <ServiceUnavailable
            serviceName="Supplier Procurement Profile"
            message={
              loadError ??
              'Supplier business categories and credential APIs await backend integration.'
            }
          />
          <Card padding="md" className="border-[#E2E8F0] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <p className="text-[#64748B]">
                You can update your personal name and contact phone via{' '}
                <span className="font-mono text-xs font-semibold text-[#0F172A]">
                  PATCH /auth/profile
                </span>{' '}
                in Supplier Settings.
              </p>
              <Link to={ROUTES.SUPPLIER_SETTINGS}>
                <Button variant="primary" size="sm">
                  Open Supplier Settings
                </Button>
              </Link>
            </div>
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          {saveSuccess && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-[#059669]"
            >
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
              <span>
                Supplier profile saved to the shared demonstration store.
              </span>
            </div>
          )}

          <ProfileCompletion profile={profile} />

          <OrganizationDetailsForm
            profile={profile}
            onChange={(next) => {
              setProfile(next)
              setSaveSuccess(false)
            }}
          />

          <SupplierCategoriesForm
            selectedCategories={profile.productCategories}
            onChange={(productCategories) => {
              setProfile({ ...profile, productCategories })
              setSaveSuccess(false)
            }}
          />

          <CredentialOverview
            credentials={profile.credentials}
            onChange={(credentials) => {
              setProfile({ ...profile, credentials })
              setSaveSuccess(false)
            }}
          />
        </div>
      )}
    </DashboardLayout>
  )
}
