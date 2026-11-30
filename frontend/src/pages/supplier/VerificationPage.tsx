import { AlertCircle, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { DashboardLayout } from '../../components/layout'
import { SupplierCredentialCard } from '../../components/supplier/verification/SupplierCredentialCard'
import { VerificationRequestHistory } from '../../components/supplier/verification/VerificationRequestHistory'
import { Card, EmptyState, Select, Spinner } from '../../components/ui'
import { VerificationRequestModal } from '../../components/verification/VerificationRequestModal'
import { VerificationRequirementCard } from '../../components/verification/VerificationRequirementCard'
import { ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useVerification } from '../../hooks/useVerification'
import { useVerificationHistory } from '../../hooks/useVerificationHistory'
import { getSupplierProfile } from '../../services/supplierService'
import type { SupplierProfile } from '../../types/supplier'
import type { VerificationRequirementRecord } from '../../types/verification'

export function VerificationPage() {
  const { user } = useAuth()
  const {
    requirements,
    tenders,
    isLoading,
    isMutating,
    error,
    submitVerificationRequest,
  } = useVerification({ supplierId: user?.id })
  const { history, refresh: refreshHistory } = useVerificationHistory(user?.id)

  const [profile, setProfile] = useState<SupplierProfile | null>(null)
  const [selectedTenderId, setSelectedTenderId] = useState('ALL')
  const [activeRequirement, setActiveRequirement] =
    useState<VerificationRequirementRecord | null>(null)

  useEffect(() => {
    if (!user) return
    let active = true
    getSupplierProfile(user).then((p) => {
      if (active) setProfile(p)
    })
    return () => {
      active = false
    }
  }, [user])

  const filteredRequirements = useMemo(() => {
    if (selectedTenderId === 'ALL') return requirements
    return requirements.filter((r) => r.tenderId === selectedTenderId)
  }, [requirements, selectedTenderId])

  const tenderOptions = useMemo(() => {
    const ids = new Set(requirements.map((r) => r.tenderId))
    return [
      { value: 'ALL', label: 'All Applicable Tenders' },
      ...tenders
        .filter((t) => ids.has(t.id))
        .map((t) => ({
          value: t.id,
          label: `${t.reference} — ${t.title}`,
        })),
    ]
  }, [requirements, tenders])

  return (
    <DashboardLayout
      title="Eligibility Verification"
      subtitle="Inspect tender eligibility criteria, self-declared credentials and simulated Midnight proof requests."
      breadcrumbs={[
        { label: 'Supplier Portal', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'Verification' },
      ]}
    >
      <div className="space-y-6">
        {profile && <SupplierCredentialCard profile={profile} />}

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <Card variant="default" padding="md">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Tender Eligibility Verification Requirements
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Self-declared credentials are never automatically marked
                verified. Request simulated verification per requirement below.
              </p>
            </div>
            <div className="w-full sm:w-72">
              <Select
                label="Filter by Tender"
                options={tenderOptions}
                value={selectedTenderId}
                onChange={(e) => setSelectedTenderId(e.target.value)}
              />
            </div>
          </div>
        </Card>

        {isLoading ? (
          <Card variant="default" padding="lg">
            <div className="flex flex-col items-center justify-center gap-3 py-12">
              <Spinner size="lg" label="Loading verification requirements" />
              <p className="text-sm text-[#64748B]">
                Loading supplier verification records...
              </p>
            </div>
          </Card>
        ) : filteredRequirements.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No verification requirements yet"
            description="Submit a quotation on an open tender to view and request eligibility verifications here."
          />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filteredRequirements.map((req) => (
              <VerificationRequirementCard
                key={req.id}
                requirement={req}
                isBusy={isMutating}
                onRequestVerification={setActiveRequirement}
              />
            ))}
          </div>
        )}

        <VerificationRequestHistory history={history} />
      </div>

      <VerificationRequestModal
        requirement={activeRequirement}
        isOpen={Boolean(activeRequirement)}
        isBusy={isMutating}
        onClose={() => setActiveRequirement(null)}
        onSubmitRequest={async (input) => {
          const res = await submitVerificationRequest(input)
          await refreshHistory()
          return res
        }}
      />
    </DashboardLayout>
  )
}
