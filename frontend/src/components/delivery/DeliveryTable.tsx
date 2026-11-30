import { ArrowRight, SearchCheck, Truck } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  getBuyerDeliveryDetailsRoute,
  getBuyerDeliveryInspectionRoute,
  getSupplierCreateDeliveryRoute,
  getSupplierDeliveryDetailsRoute,
} from '../../constants/routes'
import type { DeliveryRecord } from '../../types/delivery'
import { canSubmitDelivery } from '../../utils/deliveryStateMachine'
import { formatDateShort } from '../../utils/tenderFormatters'
import { EscrowStatusBadge } from '../escrow/EscrowStatusBadge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { DeliveryStatusBadge } from './DeliveryStatusBadge'

interface DeliveryTableProps {
  deliveries: DeliveryRecord[]
  role: 'buyer' | 'supplier'
}

export function DeliveryTable({ deliveries, role }: DeliveryTableProps) {
  if (deliveries.length === 0) {
    return (
      <Card padding="lg" className="border-[#E2E8F0] bg-white">
        <EmptyState
          icon={Truck}
          title="No deliveries match your filters"
          description={
            role === 'supplier'
              ? 'Awarded contracts ready for fulfillment will appear here.'
              : 'Deliveries associated with awarded contracts will appear here.'
          }
        />
      </Card>
    )
  }

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-[#64748B]">
              <th className="py-2.5 pr-3 font-semibold">Delivery / Contract</th>
              <th className="py-2.5 pr-3 font-semibold">
                {role === 'buyer' ? 'Selected Supplier' : 'Purchasing Organization'}
              </th>
              <th className="py-2.5 pr-3 font-semibold">Tender Title</th>
              <th className="py-2.5 pr-3 font-semibold">Expected</th>
              {role === 'buyer' ? (
                <th className="py-2.5 pr-3 font-semibold">Submitted</th>
              ) : null}
              <th className="py-2.5 pr-3 font-semibold">Delivery Status</th>
              <th className="py-2.5 pr-3 font-semibold">Payment Status</th>
              <th className="py-2.5 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {deliveries.map((del) => {
              const detailsHref =
                role === 'buyer'
                  ? getBuyerDeliveryDetailsRoute(del.id)
                  : getSupplierDeliveryDetailsRoute(del.id)
              const canPrepare =
                role === 'supplier' && canSubmitDelivery(del).allowed
              const canInspect =
                role === 'buyer' &&
                ['Submitted', 'Awaiting Inspection', 'Under Inspection'].includes(
                  del.status,
                )

              return (
                <tr key={del.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-3 pr-3">
                    <Link
                      to={detailsHref}
                      className="font-semibold text-[#0F172A] hover:text-[#2563EB] hover:underline"
                    >
                      {del.deliveryReference}
                    </Link>
                    <p className="text-[11px] text-[#64748B]">
                      {del.contractReference}
                    </p>
                  </td>
                  <td className="py-3 pr-3 font-medium text-[#0F172A]">
                    {role === 'buyer'
                      ? del.supplierName
                      : del.purchasingOrganization}
                  </td>
                  <td className="py-3 pr-3">
                    <p className="font-medium text-[#0F172A]">
                      {del.tenderTitle}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {del.tenderReference}
                    </p>
                  </td>
                  <td className="py-3 pr-3 text-[#64748B]">
                    {formatDateShort(del.expectedDeliveryDate)}
                  </td>
                  {role === 'buyer' ? (
                    <td className="py-3 pr-3 text-[#64748B]">
                      {del.actualDeliveryDate
                        ? formatDateShort(del.actualDeliveryDate)
                        : 'Pending'}
                    </td>
                  ) : null}
                  <td className="py-3 pr-3">
                    <DeliveryStatusBadge status={del.status} />
                  </td>
                  <td className="py-3 pr-3">
                    <EscrowStatusBadge status={del.paymentStatus} />
                  </td>
                  <td className="py-3 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {canPrepare ? (
                        <Link to={getSupplierCreateDeliveryRoute(del.contractId)}>
                          <Button variant="primary" size="sm">
                            {del.status === 'Rejected' ||
                            del.status === 'Correction Required'
                              ? 'Resubmit Delivery'
                              : del.status === 'Draft'
                                ? 'Resume Draft'
                                : 'Prepare Delivery'}
                          </Button>
                        </Link>
                      ) : null}
                      {canInspect ? (
                        <Link to={getBuyerDeliveryInspectionRoute(del.id)}>
                          <Button
                            variant="navy"
                            size="sm"
                            leftIcon={
                              <SearchCheck
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            }
                          >
                            Inspect
                          </Button>
                        </Link>
                      ) : null}
                      <Link to={detailsHref}>
                        <Button
                          variant="outline"
                          size="sm"
                          rightIcon={
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          }
                        >
                          Details
                        </Button>
                      </Link>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
