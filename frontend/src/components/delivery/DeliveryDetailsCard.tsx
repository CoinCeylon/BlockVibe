import { AlertTriangle } from 'lucide-react'
import type { DeliveryRecord } from '../../types/delivery'
import { formatDateShort, formatDateTime } from '../../utils/tenderFormatters'
import { EscrowStatusBadge } from '../escrow/EscrowStatusBadge'
import { Card } from '../ui/Card'
import { DeliveryStatusBadge } from './DeliveryStatusBadge'

interface DeliveryDetailsCardProps {
  delivery: DeliveryRecord
}

export function DeliveryDetailsCard({ delivery }: DeliveryDetailsCardProps) {
  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#64748B]">
              {delivery.deliveryReference}
            </span>
            <DeliveryStatusBadge status={delivery.status} />
            <EscrowStatusBadge status={delivery.paymentStatus} />
          </div>
          <h2 className="mt-1 text-lg font-bold text-[#0F172A]">
            {delivery.tenderTitle}
          </h2>
          <p className="text-xs text-[#64748B]">
            Contract {delivery.contractReference} • Tender{' '}
            {delivery.tenderReference} • Quotation {delivery.quotationReference}
          </p>
        </div>

        <div className="text-right text-xs">
          <p className="text-[#64748B]">Expected Deadline</p>
          <p className="font-semibold text-[#0F172A]">
            {formatDateShort(delivery.expectedDeliveryDate)}
          </p>
          {delivery.actualDeliveryDate ? (
            <p className="mt-0.5 text-[#059669]">
              Delivered: {formatDateShort(delivery.actualDeliveryDate)}
            </p>
          ) : null}
        </div>
      </div>

      {delivery.rejectionReason ? (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">
              {delivery.status === 'Correction Required'
                ? 'Buyer Requested Delivery Correction'
                : 'Delivery Rejected During Inspection'}
            </p>
            <p className="mt-0.5">{delivery.rejectionReason}</p>
            {delivery.correctiveActionRequest ? (
              <p className="mt-1 text-[11px] font-medium">
                Corrective action: {delivery.correctiveActionRequest}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {delivery.hasPartialQuantityWarning ? (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <p>
            Partial delivery quantity detected: delivered quantities are below
            the full contracted quantities and cannot automatically authorize
            full escrow settlement.
          </p>
        </div>
      ) : null}

      <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <dt className="text-[#64748B]">Purchasing Organization</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {delivery.purchasingOrganization}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Awarded Supplier</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {delivery.supplierName}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Delivery Location</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {delivery.deliveryLocation}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Delivery Method &amp; Contact</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {delivery.deliveryMethod} • {delivery.deliveryContactPerson}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Tracking Reference</dt>
          <dd className="mt-0.5 font-mono text-[#0F172A]">
            {delivery.trackingReference || 'Not entered'}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Acceptance Confirmation</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {delivery.acceptedAt
              ? `${delivery.acceptedBy ?? 'Buyer'} (${formatDateTime(delivery.acceptedAt)})`
              : 'Pending buyer inspection acceptance'}
          </dd>
        </div>
      </dl>
    </Card>
  )
}
