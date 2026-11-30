import { ArrowRight, Award, Building2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  getSupplierContractDetailsRoute,
  getSupplierCreateDeliveryRoute,
  ROUTES,
} from '../../../constants/routes'
import type { AwardedContractRecord } from '../../../types/contract'
import { formatDateShort, formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Card } from '../../ui'

export interface AwardedContractCardProps {
  contract: AwardedContractRecord
}

export function AwardedContractCard({ contract }: AwardedContractCardProps) {
  return (
    <Card variant="default" padding="md" hoverable>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-[#059669]">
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
          <h3 className="mt-2 text-base font-bold text-[#0F172A]">
            {contract.tenderTitle}
          </h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#64748B]">
            <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {contract.purchasingOrganization} · Tender{' '}
              {contract.tenderReference}
            </span>
          </p>
        </div>

        <div className="text-right">
          <p className="text-[11px] text-[#64748B]">Contract Value</p>
          <p className="text-lg font-bold text-[#0F172A]">
            {formatLkr(contract.contractAmountLkr)}
          </p>
        </div>
      </div>

      <dl className="mt-4 grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs sm:grid-cols-3">
        <div>
          <dt className="text-[#64748B]">Award Date</dt>
          <dd className="mt-0.5 font-semibold text-[#0F172A]">
            {formatDateShort(contract.awardedAt)}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Delivery Window</dt>
          <dd className="mt-0.5 font-semibold text-[#0F172A]">
            {contract.deliveryDays} days ({formatDateShort(contract.expectedDeliveryDate)})
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Warranty</dt>
          <dd className="mt-0.5 font-semibold text-[#0F172A]">
            {contract.warrantyDetails}
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[#E2E8F0] pt-3">
        {contract.contractStatus !== 'Completed' ? (
          <Link to={getSupplierCreateDeliveryRoute(contract.id)}>
            <Button variant="outline" size="sm">
              Prepare Delivery
            </Button>
          </Link>
        ) : null}
        <Link to={ROUTES.SUPPLIER_PAYMENTS}>
          <Button variant="outline" size="sm">
            View Payments
          </Button>
        </Link>
        <Link to={getSupplierContractDetailsRoute(contract.id)}>
          <Button
            variant="primary"
            size="sm"
            rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            View Contract
          </Button>
        </Link>
      </div>
    </Card>
  )
}
