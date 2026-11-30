import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import type { VerificationStatus } from '../../types/verification'

export interface VerificationProgressProps {
  status: VerificationStatus | 'Idle'
}

export function VerificationProgress({ status }: VerificationProgressProps) {
  if (status === 'Idle') {
    return null
  }

  if (status === 'Processing') {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-[#2563EB]">
        <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
        <span>
          Simulating Midnight proof verification flow (Demo Mode — no live
          network request)...
        </span>
      </div>
    )
  }

  if (status === 'Verified') {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-[#059669]">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Simulated verification succeeded. Marked as{' '}
          <strong>Simulated Demo Result</strong> (not a live Midnight ZK proof).
        </span>
      </div>
    )
  }

  return (
    <div
      role="alert"
      className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
    >
      <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        Verification state: <strong>{status}</strong>. Failed or unavailable
        requests never count as verified.
      </span>
    </div>
  )
}
