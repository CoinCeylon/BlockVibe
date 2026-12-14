import type { PreparedTransactionSummary } from '../../services/escrowService'
import { formatLkr } from '../../utils/tenderFormatters'
import {
  formatCardanoPreprodDeposit,
  formatTada,
  shortenWalletAddress,
} from '../../utils/transactionFormatters'

interface FundingReviewProps {
  summary: PreparedTransactionSummary
  mode: 'funding' | 'release'
}

export function FundingReview({ summary, mode }: FundingReviewProps) {
  return (
    <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
      <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
        <span className="font-semibold text-[#0F172A]">
          {mode === 'funding'
            ? 'Testnet / Demo Settlement Summary'
            : 'Supplier Release Settlement Summary'}
        </span>
        <span className="rounded bg-[#0F172A] px-2 py-0.5 text-[11px] font-medium text-white">
          {summary.network}
        </span>
      </div>

      <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div>
          <dt className="text-[#64748B]">Escrow Reference</dt>
          <dd className="font-semibold text-[#0F172A]">
            {summary.escrowReference}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Awarded Supplier</dt>
          <dd className="font-semibold text-[#0F172A]">{summary.supplierName}</dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Procurement Value (LKR)</dt>
          <dd className="font-semibold text-[#0F172A]">
            {formatLkr(summary.contractAmountLkr)}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">
            {mode === 'funding'
              ? 'Cardano Preprod Demo Escrow'
              : 'Cardano Preprod Release'}
          </dt>
          <dd className="font-semibold text-[#059669]">
            {formatCardanoPreprodDeposit(summary.settlementAmountTada)}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Estimated Network Fee</dt>
          <dd className="font-medium text-[#0F172A]">
            {formatTada(summary.estimatedFeeTada)}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Wallet Account</dt>
          <dd className="font-mono text-[#0F172A]">
            {shortenWalletAddress(summary.walletAddress)}
          </dd>
        </div>
      </dl>

      <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-[11px] text-[#0F172A]">
        LKR procurement value and Cardano Preprod ADA escrow deposit are displayed strictly separately with no currency conversion. No live Cardano Mainnet funds are moved.
      </div>
    </div>
  )
}
