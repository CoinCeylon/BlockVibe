import { TransactionHistoryTable } from '../../transactions/TransactionHistoryTable'
import type { EscrowTransactionRecord } from '../../../types/transaction'

interface EscrowAuditTableProps {
  transactions: EscrowTransactionRecord[]
}

export function EscrowAuditTable({ transactions }: EscrowAuditTableProps) {
  return (
    <TransactionHistoryTable
      transactions={transactions}
      title="Auditor Escrow Transaction Oversight (Read-Only)"
      showFilters={true}
    />
  )
}
