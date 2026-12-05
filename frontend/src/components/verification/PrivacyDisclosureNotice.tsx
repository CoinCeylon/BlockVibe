import { EyeOff, ShieldCheck } from 'lucide-react'
import { Card } from '../ui'

export interface PrivacyDisclosureNoticeProps {
  privateAttribute: string
  publicCondition: string
  isSimulatedDemo?: boolean
}

export function PrivacyDisclosureNotice({
  privateAttribute,
  publicCondition,
  isSimulatedDemo = true,
}: PrivacyDisclosureNoticeProps) {
  return (
    <Card variant="muted" padding="sm">
      <div className="grid gap-3 text-xs sm:grid-cols-2">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
          <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
            <EyeOff className="h-3.5 w-3.5 text-[#2563EB]" aria-hidden="true" />
            <span>Remains Private (Not Shared with Buyer)</span>
          </div>
          <p className="mt-1 leading-relaxed text-[#64748B]">
            {privateAttribute}
          </p>
        </div>

        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
          <div className="flex items-center gap-1.5 font-semibold text-[#059669]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Disclosed Condition to Verifier</span>
          </div>
          <p className="mt-1 leading-relaxed text-[#0F172A]">
            {publicCondition}
          </p>
        </div>
      </div>

      {isSimulatedDemo && (
        <p className="mt-2.5 text-[11px] text-[#64748B]">
          Demo Notice: Midnight smart contracts are not connected yet. Proof
          requests here simulate the selective-disclosure interface without
          collecting wallet seed phrases or generating fake ZK proof hashes.
        </p>
      )}
    </Card>
  )
}
