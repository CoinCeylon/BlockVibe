import { AlertTriangle, CheckCircle2, Lock } from 'lucide-react'
import type {
  QuotationIntegrityRecord,
  QuotationSnapshotValues,
} from '../../types/verification'
import { formatDateTime } from '../../utils/tenderFormatters'
import { Badge, Card, CardDescription, CardHeader, CardTitle } from '../ui'
import { TamperingDemo } from './TamperingDemo'

export interface QuotationIntegrityPanelProps {
  integrity: QuotationIntegrityRecord
  isBusy: boolean
  onVerifyIntegrity: () => Promise<void>
  onSimulateTamper: (modified: QuotationSnapshotValues) => Promise<void>
  onResetDemo: () => Promise<void>
}

export function QuotationIntegrityPanel({
  integrity,
  isBusy,
  onSimulateTamper,
  onResetDemo,
}: QuotationIntegrityPanelProps) {
  const isTampered =
    integrity.integrityStatus === 'Tampering Detected (Local Mismatch)'

  return (
    <Card variant="default" padding="md">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <CardHeader className="mb-0">
          <div className="flex items-center gap-2">
            <Lock className="h-4.5 w-4.5 text-[#10B981]" aria-hidden="true" />
            <CardTitle>Quotation Integrity &amp; Commitment Check</CardTitle>
          </div>
          <CardDescription>
            Local deterministic hash comparison in demo mode—does not prove
            on-chain Midnight commitment registration
          </CardDescription>
        </CardHeader>

        <Badge
          variant={isTampered ? 'red' : 'emerald'}
          size="md"
          icon={
            isTampered ? (
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            )
          }
        >
          {integrity.integrityStatus}
        </Badge>
      </div>

      {isTampered && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Tampering Warning: Local Hash Mismatch Detected
            </p>
            <p className="mt-0.5">
              The modified copy differs from the original quotation snapshot.
              Original submission values remain preserved.
            </p>
          </div>
        </div>
      )}

      <dl className="grid gap-3 text-xs sm:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <dt className="text-[#64748B]">
            Original Quotation Local Hash (Demo)
          </dt>
          <dd className="mt-1 font-mono font-semibold text-[#0F172A]">
            {integrity.originalLocalHash}
          </dd>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <dt className="text-[#64748B]">Current Copy Local Hash (Demo)</dt>
          <dd
            className={`mt-1 font-mono font-semibold ${
              isTampered ? 'text-red-600' : 'text-[#059669]'
            }`}
          >
            {integrity.currentLocalHash}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Midnight Commitment Registration</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {integrity.commitmentRegistrationStatus}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">
            Midnight Transaction Reference (When Integrated)
          </dt>
          <dd className="mt-0.5 font-mono text-[#64748B]">
            {integrity.midnightTransactionReference ??
              'Not available in offline demo mode'}
          </dd>
        </div>
      </dl>

      <p className="mt-2 text-[11px] text-[#64748B]">
        Last local check: {formatDateTime(integrity.checkedAt)}
      </p>

      <TamperingDemo
        integrity={integrity}
        isBusy={isBusy}
        onSimulateTamper={onSimulateTamper}
        onReset={onResetDemo}
      />
    </Card>
  )
}
