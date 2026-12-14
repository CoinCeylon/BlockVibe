import { ArrowRight, CheckCircle2, Landmark, Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getBuyerEscrowDetailsRoute } from '../../constants/routes'
import type { EscrowRecord } from '../../types/escrow'
import { canFundEscrow, canReleaseEscrow } from '../../utils/escrowStateMachine'
import { formatDateShort, formatLkr } from '../../utils/tenderFormatters'
import { formatTada } from '../../utils/transactionFormatters'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { EscrowStatusBadge } from './EscrowStatusBadge'

interface EscrowTableProps {
  escrows: EscrowRecord[]
  onFundEscrow: (escrow: EscrowRecord) => void
  onReleasePayment: (escrow: EscrowRecord) => void
}

export function EscrowTable({
  escrows,
  onFundEscrow,
  onReleasePayment,
}: EscrowTableProps) {
  if (escrows.length === 0) {
    return (
      <Card padding="lg" className="border-[#E2E8F0] bg-white">
        <EmptyState
          icon={Landmark}
          title="No awarded contract escrows found"
          description="Award a tender in the Evaluation module to initialize a linked escrow record."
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
              <th className="py-2.5 pr-3 font-semibold">Escrow / Tender</th>
              <th className="py-2.5 pr-3 font-semibold">Awarded Supplier</th>
              <th className="py-2.5 pr-3 font-semibold">Procurement Value (LKR)</th>
              <th className="py-2.5 pr-3 font-semibold">Cardano Preprod Escrow</th>
              <th className="py-2.5 pr-3 font-semibold">Delivery Gate</th>
              <th className="py-2.5 pr-3 font-semibold">Status</th>
              <th className="py-2.5 pr-3 font-semibold">Updated</th>
              <th className="py-2.5 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {escrows.map((escrow) => {
              const fundCheck = canFundEscrow(escrow)
              const releaseCheck = canReleaseEscrow(escrow)

              return (
                <tr key={escrow.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-3 pr-3">
                    <Link
                      to={getBuyerEscrowDetailsRoute(escrow.id)}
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
                  <td className="py-3 pr-3">
                    <p className="font-medium text-[#0F172A]">
                      {escrow.supplierName}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {escrow.quotationReference}
                    </p>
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
                  <td className="py-3 pr-3">
                    {escrow.deliveryStatus === 'Confirmed' ? (
                      <span className="inline-flex items-center gap-1 font-medium text-[#059669]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Confirmed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#64748B]">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        Not Confirmed
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-3">
                    <EscrowStatusBadge status={escrow.status} />
                  </td>
                  <td className="py-3 pr-3 text-[#64748B]">
                    {formatDateShort(escrow.updatedAt)}
                  </td>
                  <td className="py-3 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {fundCheck.allowed ? (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => onFundEscrow(escrow)}
                        >
                          Fund Escrow
                        </Button>
                      ) : null}
                      {releaseCheck.allowed ? (
                        <Button
                          variant="navy"
                          size="sm"
                          onClick={() => onReleasePayment(escrow)}
                        >
                          Release
                        </Button>
                      ) : null}
                      <Link to={getBuyerEscrowDetailsRoute(escrow.id)}>
                        <Button
                          variant="outline"
                          size="sm"
                          rightIcon={
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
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
