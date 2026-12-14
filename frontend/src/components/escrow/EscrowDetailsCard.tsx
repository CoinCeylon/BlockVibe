import type { EscrowRecord } from '../../types/escrow'
import { formatDateTime, formatLkr } from '../../utils/tenderFormatters'
import {
  formatCardanoPreprodDeposit,
  shortenWalletAddress,
} from '../../utils/transactionFormatters'
import { Card } from '../ui/Card'
import { EscrowStatusBadge } from './EscrowStatusBadge'

interface EscrowDetailsCardProps {
  escrow: EscrowRecord
}

export function EscrowDetailsCard({ escrow }: EscrowDetailsCardProps) {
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
            Contract {escrow.contractReference} • Tender {escrow.tenderReference} •
            Quote {escrow.quotationReference}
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
          <dt className="text-[#64748B]">Purchasing Organization</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {escrow.purchasingOrganization}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Awarded Supplier</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {escrow.supplierName}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Execution Mode / Network</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {escrow.network}
            {escrow.isDemoRecord ? ' (Simulated)' : ''}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Funding Wallet</dt>
          <dd className="mt-0.5 font-mono text-[#0F172A]">
            {shortenWalletAddress(escrow.fundingWalletAddress)}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Supplier Settlement Target</dt>
          <dd className="mt-0.5 font-mono text-[#0F172A]">
            {shortenWalletAddress(escrow.supplierSettlementRef)}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Smart Contract Validator</dt>
          <dd className="mt-0.5 text-[#64748B]">
            {escrow.scriptAddress ?? 'Pending Cardano validator deployment (Demo Mode)'}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Funded At</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {escrow.fundedAt ? formatDateTime(escrow.fundedAt) : 'Not funded yet'}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Released At</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {escrow.releasedAt ? formatDateTime(escrow.releasedAt) : 'Not released'}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Latest Ledger Reference</dt>
          <dd className="mt-0.5 font-mono text-[#0F172A]">
            {escrow.latestDemoRef ?? 'None yet'}
          </dd>
        </div>
      </dl>

      {escrow.lastError ? (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span className="font-semibold">Latest Escrow Notice: </span>
          {escrow.lastError}
        </div>
      ) : null}
    </Card>
  )
}
