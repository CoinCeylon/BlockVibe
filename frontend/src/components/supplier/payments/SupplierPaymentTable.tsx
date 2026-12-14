import { ArrowRight, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getSupplierPaymentDetailsRoute } from '../../../constants/routes'
import type { EscrowRecord } from '../../../types/escrow'
import { formatDateShort, formatLkr } from '../../../utils/tenderFormatters'
import { formatTada } from '../../../utils/transactionFormatters'
import { EscrowStatusBadge } from '../../escrow/EscrowStatusBadge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { EmptyState } from '../../ui/EmptyState'

interface SupplierPaymentTableProps {
  escrows: EscrowRecord[]
}

export function SupplierPaymentTable({ escrows }: SupplierPaymentTableProps) {
  if (escrows.length === 0) {
    return (
      <Card padding="lg" className="border-[#E2E8F0] bg-white">
        <EmptyState
          icon={Wallet}
          title="No awarded escrow payments yet"
          description="When one of your submitted quotations is awarded a contract, its linked payment escrow status will appear here."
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
              <th className="py-2.5 pr-3 font-semibold">Escrow / Contract</th>
              <th className="py-2.5 pr-3 font-semibold">Purchasing Organization</th>
              <th className="py-2.5 pr-3 font-semibold">Procurement Value (LKR)</th>
              <th className="py-2.5 pr-3 font-semibold">Cardano Preprod Escrow</th>
              <th className="py-2.5 pr-3 font-semibold">Delivery Gate</th>
              <th className="py-2.5 pr-3 font-semibold">Escrow Status</th>
              <th className="py-2.5 pr-3 font-semibold">Updated</th>
              <th className="py-2.5 text-right font-semibold">Inspect</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {escrows.map((escrow) => (
              <tr key={escrow.id} className="hover:bg-[#F8FAFC]">
                <td className="py-3 pr-3">
                  <Link
                    to={getSupplierPaymentDetailsRoute(escrow.id)}
                    className="font-semibold text-[#0F172A] hover:text-[#2563EB] hover:underline"
                  >
                    {escrow.escrowReference}
                  </Link>
                  <p className="text-[11px] font-medium text-[#0F172A]">
                    {escrow.tenderTitle}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    {escrow.contractReference}
                  </p>
                </td>
                <td className="py-3 pr-3 text-[#0F172A]">
                  {escrow.purchasingOrganization}
                </td>
                <td className="py-3 pr-3 font-semibold text-[#0F172A]">
                  {formatLkr(escrow.contractAmountLkr)}
                </td>
                <td className="py-3 pr-3">
                  <span className="font-semibold text-[#059669]">
                    {formatTada(escrow.settlementAmountTada)} on Cardano Preprod
                  </span>
                  <p className="text-[11px] text-[#64748B]">
                    {escrow.network} (No LKR conversion)
                  </p>
                </td>
                <td className="py-3 pr-3 text-[#64748B]">
                  {escrow.deliveryStatus}
                </td>
                <td className="py-3 pr-3">
                  <EscrowStatusBadge status={escrow.status} />
                </td>
                <td className="py-3 pr-3 text-[#64748B]">
                  {formatDateShort(escrow.updatedAt)}
                </td>
                <td className="py-3 text-right">
                  <Link to={getSupplierPaymentDetailsRoute(escrow.id)}>
                    <Button
                      variant="outline"
                      size="sm"
                      rightIcon={
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      }
                    >
                      View Escrow
                    </Button>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
