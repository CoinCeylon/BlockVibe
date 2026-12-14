import { Eye, ShieldCheck } from 'lucide-react'
import { useAuth } from '../../../hooks/useAuth'
import { useIntegrationMode } from '../../../hooks/useIntegrationMode'
import { AUDITOR_DISCLOSURE_POLICY_TEXT } from '../../../services/auditService'
import { Badge } from '../../ui/Badge'
import { Card } from '../../ui/Card'

export function AuditorWelcome() {
  const { user, activeOrganization } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const displayOrg =
    activeOrganization?.organizationName ||
    user?.organizationName ||
    'Procurement Oversight Unit'

  return (
    <Card
      variant="dark"
      padding="md"
      className="border-[#1E293B] bg-[#0F172A] text-white"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="emerald"
              icon={<Eye className="h-3 w-3" aria-hidden="true" />}
            >
              Read-Only Oversight Access
            </Badge>
            <Badge variant={isIntegrationMode ? 'blue' : 'darkSurface'}>
              {isIntegrationMode ? 'Integration Mode · Tender API' : 'Demo Mode'}
            </Badge>
          </div>
          <h2 className="mt-2.5 text-xl font-bold text-white">
            Welcome back, {user?.fullName || 'Independent Auditor'}
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            {displayOrg} •{' '}
            {isIntegrationMode
              ? 'Inspect authorized published tenders returned by GET /tenders. Audit event history, Midnight verification, delivery, and escrow APIs await backend integration.'
              : 'Inspect authorized procurement timelines, Midnight verification summaries, delivery acceptance records, and Cardano/demo escrow settlements.'}
          </p>
          <p className="mt-2.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3 py-2 text-[11px] text-slate-300">
            {isIntegrationMode
              ? 'Auditor Oversight Scope: Only authorized previously published tenders returned by the backend Tender API are shown. Draft tenders remain inaccessible, and downstream procurement modules await backend APIs.'
              : AUDITOR_DISCLOSURE_POLICY_TEXT}
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-3.5 py-2.5 text-xs">
          <ShieldCheck
            className="h-4 w-4 text-[#10B981]"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold text-white">Authorized Identity</p>
            <p className="text-[11px] text-slate-300">{user?.email}</p>
          </div>
        </div>
      </div>
    </Card>
  )
}
