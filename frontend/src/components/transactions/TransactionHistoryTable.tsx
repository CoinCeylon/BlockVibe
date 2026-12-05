import { Receipt } from 'lucide-react'
import { useMemo, useState } from 'react'
import { filterTransactions } from '../../services/transactionService'
import type {
  EscrowTransactionRecord,
  TransactionFilterState,
} from '../../types/transaction'
import { formatDateTime } from '../../utils/tenderFormatters'
import { formatTada } from '../../utils/transactionFormatters'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'
import { Input } from '../ui/Input'
import { Select } from '../ui/Select'
import { ExplorerLink } from './ExplorerLink'
import { TransactionDetails } from './TransactionDetails'
import { TransactionStatusBadge } from './TransactionStatusBadge'

interface TransactionHistoryTableProps {
  transactions: EscrowTransactionRecord[]
  title?: string
  showFilters?: boolean
}

export function TransactionHistoryTable({
  transactions,
  title = 'Escrow Transaction History',
  showFilters = true,
}: TransactionHistoryTableProps) {
  const [filters, setFilters] = useState<TransactionFilterState>({
    search: '',
    category: 'All',
    status: 'All',
  })
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null)

  const filtered = useMemo(
    () => filterTransactions(transactions, filters),
    [transactions, filters],
  )

  const selectedTransaction = useMemo(
    () => filtered.find((tx) => tx.id === selectedTxId) ?? null,
    [filtered, selectedTxId],
  )

  return (
    <div className="space-y-4">
      <Card padding="md" className="border-[#E2E8F0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">{title}</h3>
            <p className="text-xs text-[#64748B]">
              Chronological record of escrow funding, payment releases, and
              refunds.
            </p>
          </div>
          <Badge variant="neutral">{filtered.length} records</Badge>
        </div>

        {showFilters ? (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              placeholder="Search reference, escrow, supplier..."
              value={filters.search}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, search: e.target.value }))
              }
            />
            <Select
              value={filters.category}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  category: e.target.value as TransactionFilterState['category'],
                }))
              }
              options={[
                { label: 'All Categories', value: 'All' },
                { label: 'Escrow Funding', value: 'Escrow Funding' },
                { label: 'Payment Release', value: 'Payment Release' },
                { label: 'Refund', value: 'Refund' },
              ]}
            />
            <Select
              value={filters.status}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  status: e.target.value as TransactionFilterState['status'],
                }))
              }
              options={[
                { label: 'All Statuses', value: 'All' },
                { label: 'Confirmed', value: 'Confirmed' },
                { label: 'User Rejected', value: 'User Rejected' },
                { label: 'Confirmation Timeout', value: 'Confirmation Timeout' },
                { label: 'Failed', value: 'Failed' },
              ]}
            />
          </div>
        ) : null}

        {filtered.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={Receipt}
              title="No matching transactions"
              description="Escrow funding, release, and refund transactions will appear here once submitted."
            />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="py-2.5 pr-3 font-semibold">Reference</th>
                  <th className="py-2.5 pr-3 font-semibold">Category</th>
                  <th className="py-2.5 pr-3 font-semibold">Escrow / Tender</th>
                  <th className="py-2.5 pr-3 font-semibold">Amount (tADA)</th>
                  <th className="py-2.5 pr-3 font-semibold">Network</th>
                  <th className="py-2.5 pr-3 font-semibold">Status</th>
                  <th className="py-2.5 pr-3 font-semibold">Timestamp</th>
                  <th className="py-2.5 text-right font-semibold">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 pr-3">
                      <ExplorerLink
                        onChainTxHash={tx.onChainTxHash}
                        demoReference={tx.demoReference}
                        network={tx.network}
                        isDemoTransaction={tx.isDemoTransaction}
                      />
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-[#0F172A]">
                      {tx.category}
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-[#0F172A]">
                        {tx.escrowReference}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {tx.tenderTitle}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-[#0F172A]">
                      {formatTada(tx.amountTada)}
                    </td>
                    <td className="py-2.5 pr-3 text-[#64748B]">{tx.network}</td>
                    <td className="py-2.5 pr-3">
                      <TransactionStatusBadge status={tx.status} />
                    </td>
                    <td className="py-2.5 pr-3 text-[#64748B]">
                      {formatDateTime(tx.confirmedAt ?? tx.createdAt)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedTxId((prev) =>
                            prev === tx.id ? null : tx.id,
                          )
                        }
                        className="font-medium text-[#2563EB] hover:underline"
                      >
                        {selectedTxId === tx.id ? 'Hide' : 'View'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selectedTransaction ? (
        <TransactionDetails transaction={selectedTransaction} />
      ) : null}
    </div>
  )
}
