import { Lock } from 'lucide-react'
import type { QuotationRecord } from '../../../types/quotation'
import type { Tender } from '../../../types/tender'
import { formatDateShort } from '../../../utils/tenderFormatters'
import { Badge } from '../../ui/Badge'
import { Card } from '../../ui/Card'

interface ContractInformationStepProps {
  tender: Tender
  winningQuote: QuotationRecord
}

export function ContractInformationStep({
  tender,
  winningQuote,
}: ContractInformationStepProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs text-[#64748B]">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#0F172A]" aria-hidden="true" />
        <p>
          Contract terms below come directly from awarded contract{' '}
          <span className="font-semibold text-[#0F172A]">
            CTR-{tender.reference}
          </span>{' '}
          and cannot be altered by the supplier.
        </p>
      </div>

      <Card padding="md" className="border-[#E2E8F0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">
              {tender.title}
            </h3>
            <p className="text-xs text-[#64748B]">
              Tender {tender.reference} • Contract CTR-{tender.reference}
            </p>
          </div>
          <Badge variant="emerald">Awarded Contract</Badge>
        </div>

        <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-[#64748B]">Purchasing Organization</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {tender.organizationName} ({tender.department})
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Delivery Deadline</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {formatDateShort(winningQuote.deliveryTerms.proposedDeliveryDate)}{' '}
              ({winningQuote.deliveryTerms.deliveryDays} days)
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Warranty Commitment</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {winningQuote.deliveryTerms.warrantyDetails}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Delivery Location</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {tender.deliveryLocation}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-[#64748B]">Contracted Products</dt>
            <dd className="mt-1 space-y-1">
              {tender.items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                >
                  <span className="font-semibold text-[#0F172A]">
                    {item.name} — {item.quantity} {item.unit}
                  </span>
                  <p className="text-[11px] text-[#64748B]">
                    Specs: {item.technicalSpecifications} • Min Warranty:{' '}
                    {item.minimumWarranty}
                  </p>
                </div>
              ))}
            </dd>
          </div>
        </dl>
      </Card>
    </div>
  )
}
