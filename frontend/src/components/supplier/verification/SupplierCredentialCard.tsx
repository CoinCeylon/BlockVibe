import type { SupplierProfile } from '../../../types/supplier'
import { Badge, Card, CardDescription, CardHeader, CardTitle } from '../../ui'

export interface SupplierCredentialCardProps {
  profile: SupplierProfile
}

export function SupplierCredentialCard({
  profile,
}: SupplierCredentialCardProps) {
  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Supplier Eligibility &amp; Credential Summary</CardTitle>
        <CardDescription>
          Credentials distinguish self-declared profile items from authenticated
          verification requirements
        </CardDescription>
      </CardHeader>

      <dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <dt className="text-[#64748B]">Organization</dt>
          <dd className="mt-1 font-semibold text-[#0F172A]">
            {profile.organizationName}
          </dd>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <dt className="text-[#64748B]">Registration Number</dt>
          <dd className="mt-1 font-mono font-semibold text-[#0F172A]">
            {profile.registrationNumber || 'Not Provided'}
          </dd>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <dt className="text-[#64748B]">Declared Experience</dt>
          <dd className="mt-1 font-semibold text-[#0F172A]">
            {profile.yearsExperience} years
          </dd>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <dt className="text-[#64748B]">Tracked Credentials</dt>
          <dd className="mt-1 font-semibold text-[#0F172A]">
            {profile.credentials.length} items
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap gap-2">
        {profile.credentials.map((cred) => (
          <Badge
            key={cred.id}
            variant={
              cred.status === 'Verified'
                ? 'emerald'
                : cred.status === 'Documents Provided'
                  ? 'blue'
                  : 'amber'
            }
            size="sm"
          >
            {cred.name} · {cred.status}
          </Badge>
        ))}
      </div>
    </Card>
  )
}
