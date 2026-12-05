import { Award, Truck, Vault } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  getSupplierCreateDeliveryRoute,
  ROUTES,
} from '../../../constants/routes'
import type { AwardedContractRecord } from '../../../types/contract'
import { formatDateShort, formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Card, CardHeader, CardTitle } from '../../ui'

export interface ContractDetailsProps {
  contract: AwardedContractRecord
}

export function ContractDetails({ contract }: ContractDetailsProps) {
  return (
    <div className="space-y-6">
      <Card variant="default" padding="md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-[#059669]">
                {contract.contractReference}
              </span>
              <Badge
                variant="emerald"
                size="sm"
                icon={<Award className="h-3 w-3" aria-hidden="true" />}
              >
                {contract.contractStatus}
              </Badge>
              <Badge variant="amber" size="sm">
                {contract.paymentStatus}
              </Badge>
            </div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              {contract.tenderTitle}
            </h2>
            <p className="text-xs text-[#64748B]">
              {contract.purchasingOrganization} · {contract.department}
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-right">
            <p className="text-[11px] font-medium text-[#64748B]">
              Awarded Contract Amount
            </p>
            <p className="text-xl font-bold text-[#059669]">
              {formatLkr(contract.contractAmountLkr)}
            </p>
          </div>
        </div>
      </Card>

      <Card variant="default" padding="md">
        <CardHeader>
          <CardTitle>Delivery, Warranty &amp; Settlement Terms</CardTitle>
        </CardHeader>

        <dl className="grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-[#64748B]">Tender Reference</dt>
            <dd className="mt-0.5 font-mono font-semibold text-[#0F172A]">
              {contract.tenderReference}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Winning Quotation</dt>
            <dd className="mt-0.5 font-mono font-semibold text-[#0F172A]">
              {contract.quotationReference}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Award Date</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {formatDateShort(contract.awardedAt)}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Delivery Duration</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {contract.deliveryDays} days (target{' '}
              {formatDateShort(contract.expectedDeliveryDate)})
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Delivery Location</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {contract.deliveryLocation}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Warranty Coverage</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {contract.warrantyDetails}
            </dd>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <dt className="text-[#64748B]">Payment Terms</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {contract.paymentTerms}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-[#2563EB]">
          <span>
            Payment escrow status ({contract.paymentStatus}) tracks buyer funding
            and delivery-verified settlement protection.
          </span>
          <div className="flex flex-wrap gap-2">
            {contract.contractStatus !== 'Completed' ? (
              <Link to={getSupplierCreateDeliveryRoute(contract.id)}>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Truck className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Prepare Delivery
                </Button>
              </Link>
            ) : null}
            <Link to={ROUTES.SUPPLIER_PAYMENTS}>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Vault className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                View Payment Escrow
              </Button>
            </Link>
          </div>
        </div>
      </Card>
    </div>
  )
}
