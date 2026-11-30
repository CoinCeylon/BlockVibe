import type { EscrowTransactionRecord } from '../../types/transaction'
import { formatDateTime } from '../../utils/tenderFormatters'
import {
  formatTada,
  shortenWalletAddress,
} from '../../utils/transactionFormatters'
import { Card } from '../ui/Card'
import { ExplorerLink } from './ExplorerLink'
import { TransactionStatusBadge } from './TransactionStatusBadge'

interface TransactionDetailsProps {
  transaction: EscrowTransactionRecord
}

export function TransactionDetails({ transaction }: TransactionDetailsProps) {
  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-[#0F172A]">
              {transaction.demoReference}
            </span>
            <TransactionStatusBadge status={transaction.status} />
          </div>
          <p className="mt-1 text-sm font-semibold text-[#0F172A]">
            {transaction.category} — {transaction.tenderTitle}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-[#64748B]">Settlement Amount</p>
          <p className="text-sm font-bold text-[#0F172A]">
            {formatTada(transaction.amountTada)}
          </p>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <dt className="text-[#64748B]">Escrow / Contract</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {transaction.escrowReference} ({transaction.contractReference})
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Network / Mode</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {transaction.network}
            {transaction.isDemoTransaction ? ' (Simulated Demo)' : ''}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Wallet</dt>
          <dd className="mt-0.5 font-mono text-[#0F172A]">
            {shortenWalletAddress(transaction.walletAddress)}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Estimated Fee</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {formatTada(transaction.networkFeeTada)}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Timestamp</dt>
          <dd className="mt-0.5 font-medium text-[#0F172A]">
            {formatDateTime(transaction.confirmedAt ?? transaction.createdAt)}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Ledger Reference</dt>
          <dd className="mt-0.5">
            <ExplorerLink
              onChainTxHash={transaction.onChainTxHash}
              demoReference={transaction.demoReference}
              network={transaction.network}
              isDemoTransaction={transaction.isDemoTransaction}
            />
          </dd>
        </div>
      </dl>

      <p className="mt-3 rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs text-[#64748B]">
        {transaction.errorMessage || transaction.summary}
      </p>
    </Card>
  )
}
