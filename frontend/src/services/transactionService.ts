import type {
  EscrowTransactionRecord,
  TransactionFilterState,
} from '../types/transaction'
import { escrowService } from './escrowService'
import { getProcurementStoreState } from './mockProcurementStore'

export async function getEscrowTransactions(
  escrowId?: string,
): Promise<EscrowTransactionRecord[]> {
  return escrowService.getTransactionHistory(escrowId)
}

export async function getSupplierTransactions(
  supplierId: string,
): Promise<EscrowTransactionRecord[]> {
  const { transactions } = getProcurementStoreState()
  return transactions
    .filter((tx) => tx.supplierId === supplierId)
    .sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
}

export function filterTransactions(
  transactions: EscrowTransactionRecord[],
  filters: TransactionFilterState,
): EscrowTransactionRecord[] {
  const query = filters.search.trim().toLowerCase()
  return transactions.filter((tx) => {
    if (filters.category !== 'All' && tx.category !== filters.category) {
      return false
    }
    if (filters.status !== 'All' && tx.status !== filters.status) {
      return false
    }
    if (!query) return true
    return (
      tx.demoReference.toLowerCase().includes(query) ||
      tx.escrowReference.toLowerCase().includes(query) ||
      tx.tenderTitle.toLowerCase().includes(query) ||
      tx.supplierName.toLowerCase().includes(query) ||
      (tx.onChainTxHash?.toLowerCase().includes(query) ?? false)
    )
  })
}
