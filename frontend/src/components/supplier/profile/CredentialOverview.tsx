import { ArrowRight, Plus, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../constants/routes'
import type {
  CredentialVerificationState,
  SupplierCredentialItem,
} from '../../../types/supplier'
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, Input } from '../../ui'
import type { BadgeVariant } from '../../ui'

export interface CredentialOverviewProps {
  credentials: SupplierCredentialItem[]
  onChange: (next: SupplierCredentialItem[]) => void
}

const CREDENTIAL_BADGE_MAP: Record<CredentialVerificationState, BadgeVariant> = {
  'Self-Declared': 'neutral',
  'Documents Provided': 'blue',
  'Pending Verification': 'amber',
  Verified: 'emerald',
}

export function CredentialOverview({
  credentials,
  onChange,
}: CredentialOverviewProps) {
  const [newName, setNewName] = useState('')
  const [newIssuer, setNewIssuer] = useState('')

  const handleAddCredential = () => {
    if (!newName.trim()) return
    const nextItem: SupplierCredentialItem = {
      id: `cred-${Date.now()}`,
      name: newName.trim(),
      issuer: newIssuer.trim() || 'Self-Declared Supplier Statement',
      status: 'Self-Declared',
    }
    onChange([...credentials, nextItem])
    setNewName('')
    setNewIssuer('')
  }

  const handleRemove = (id: string) => {
    onChange(credentials.filter((cred) => cred.id !== id))
  }

  return (
    <Card variant="default" padding="md">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <CardHeader className="mb-0">
          <CardTitle>Supporting Credentials &amp; Verification Status</CardTitle>
          <CardDescription>
            Self-declared records remain unverified until Midnight ZK checks in
            Phase 7
          </CardDescription>
        </CardHeader>

        <Link to={ROUTES.SUPPLIER_VERIFICATION}>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
            rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Midnight Verification (Future)
          </Button>
        </Link>
      </div>

      <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          New credentials added here are marked <strong>Self-Declared</strong>.
          FairTender does not automatically mark self-declared credentials as
          Verified.
        </span>
      </div>

      <ul className="space-y-2.5">
        {credentials.map((cred) => (
          <li
            key={cred.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
          >
            <div>
              <p className="font-semibold text-[#0F172A]">{cred.name}</p>
              <p className="mt-0.5 text-[#64748B]">
                Issuer: {cred.issuer}
                {cred.documentReference ? ` · Ref: ${cred.documentReference}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={CREDENTIAL_BADGE_MAP[cred.status]} size="sm">
                {cred.status}
              </Badge>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleRemove(cred.id)}
                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                aria-label={`Remove ${cred.name}`}
                leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Remove
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-4 grid gap-3 border-t border-[#E2E8F0] pt-4 sm:grid-cols-12">
        <div className="sm:col-span-5">
          <Input
            label="Add Credential Metadata"
            placeholder="e.g. ISO 9001 Certificate"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
        </div>
        <div className="sm:col-span-5">
          <Input
            label="Issuing Authority"
            placeholder="e.g. SLSI / Manufacturer"
            value={newIssuer}
            onChange={(e) => setNewIssuer(e.target.value)}
          />
        </div>
        <div className="flex items-end sm:col-span-2">
          <Button
            type="button"
            variant="secondary"
            fullWidth
            onClick={handleAddCredential}
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          >
            Add
          </Button>
        </div>
      </div>
    </Card>
  )
}
