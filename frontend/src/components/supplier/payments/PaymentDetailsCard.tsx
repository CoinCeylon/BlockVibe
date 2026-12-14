import type { EscrowRecord } from '../../../types/escrow'
import { formatDateTime, formatLkr } from '../../../utils/tenderFormatters'
import {
  formatCardanoPreprodDeposit,
  shortenWalletAddress,
} from '../../../utils/transactionFormatters'
import { EscrowStatusBadge } from '../../escrow/EscrowStatusBadge'
import { Card } from '../../ui/Card'

interface PaymentDetailsCardProps {
  escrow: EscrowRecord
}

export function PaymentDetailsCard({ escrow }: PaymentDetailsCardProps) {
  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#64748B]">
              {escrow.escrowReference}
            </span>
            <EscrowStatusBadge status={escrow.status} />
          </div>
          <h2 className="mt-1 text-lg font-bold text-[#0F172A]">
            {escrow.tenderTitle}
          </h2>
          <p className="text-xs text-[#64748B]">
            Contract {escrow.contractReference} • Buyer:{' '}
            {escrow.purchasingOrganization}
          </p>
        </div>

        <div className="text-right">
          <p className="text-xs text-[#64748B]">Procurement Value (LKR)</p>
          <p className="text-lg font-bold text-[#0F172A]">
            {formatLkr(escrow.contractAmountLkr)}
          </p>
          <p className="text-xs font-semibold text-[#059669]">
            Demo Escrow: {formatCardanoPreprodDeposit(escrow.settlementAmountTada)}
          </p>
          <p className="text-[11px] text-[#64748B]">
            No currency conversion between LKR and ADA
          </p>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <dt className="text-[#64748B]">Payment Status</dt>
          <dd className="mt-0.5 font-semibold text-[#0F172A]">
            {escrow.status}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Payout Destination Reference</dt>
          <dd className="mt-0.5 font-mono text-[#0F172A]">
            {shortenWalletAddress(escrow.supplierSettlementRef)}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Execution Mode</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {escrow.network}
            {escrow.isDemoRecord ? ' (Simulated Demo)' : ''}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Escrow Funded At</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {escrow.fundedAt
              ? formatDateTime(escrow.fundedAt)
              : 'Awaiting buyer escrow funding'}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Delivery Confirmation</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {escrow.deliveryStatus}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Payment Released At</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {escrow.releasedAt
              ? formatDateTime(escrow.releasedAt)
              : 'Awaiting delivery confirmation & buyer release'}
          </dd>
        </div>
      </dl>
    </Card>
  )
}
