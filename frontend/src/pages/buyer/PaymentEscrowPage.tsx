import { RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { EscrowFilters } from '../../components/escrow/EscrowFilters'
import { EscrowStats } from '../../components/escrow/EscrowStats'
import { EscrowTable } from '../../components/escrow/EscrowTable'
import { FundEscrowModal } from '../../components/escrow/FundEscrowModal'
import { PaymentReleaseModal } from '../../components/escrow/PaymentReleaseModal'
import { DashboardLayout } from '../../components/layout/DashboardLayout'
import { TransactionHistoryTable } from '../../components/transactions/TransactionHistoryTable'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { WalletAccountSummary } from '../../components/wallet/WalletAccountSummary'
import { WalletConnectButton } from '../../components/wallet/WalletConnectButton'
import { WalletSelectionModal } from '../../components/wallet/WalletSelectionModal'
import { ROUTES } from '../../constants/routes'
import { useEscrows } from '../../hooks/useEscrows'
import type { EscrowFilterState, EscrowRecord } from '../../types/escrow'

export function PaymentEscrowPage() {
  const { escrows, transactions, isLoading, error, reload } = useEscrows()

  const [filters, setFilters] = useState<EscrowFilterState>({
    search: '',
    status: 'All',
    supplierId: 'All',
    sortBy: 'updated_desc',
  })

  const [walletModalOpen, setWalletModalOpen] = useState(false)
  const [fundingEscrow, setFundingEscrow] = useState<EscrowRecord | null>(null)
  const [releasingEscrow, setReleasingEscrow] = useState<EscrowRecord | null>(
    null,
  )

  const filteredEscrows = useMemo(() => {
    const query = filters.search.trim().toLowerCase()
    const matches = escrows.filter((e) => {
      if (filters.status !== 'All' && e.status !== filters.status) return false
      if (filters.supplierId !== 'All' && e.supplierId !== filters.supplierId)
        return false
      if (!query) return true
      return (
        e.escrowReference.toLowerCase().includes(query) ||
        e.contractReference.toLowerCase().includes(query) ||
        e.tenderReference.toLowerCase().includes(query) ||
        e.tenderTitle.toLowerCase().includes(query) ||
        e.supplierName.toLowerCase().includes(query)
      )
    })

    return [...matches].sort((a, b) => {
      switch (filters.sortBy) {
        case 'updated_asc':
          return (
            new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
          )
        case 'amount_desc':
          return b.contractAmountLkr - a.contractAmountLkr
        case 'amount_asc':
          return a.contractAmountLkr - b.contractAmountLkr
        case 'updated_desc':
        default:
          return (
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          )
      }
    })
  }, [escrows, filters])

  return (
    <DashboardLayout
      title="Payment Escrow"
      subtitle="Connect a Demo or Preprod wallet, fund awarded contract escrows, and manage delivery-gated settlement."
      breadcrumbs={[
        { label: 'Buyer Dashboard', href: ROUTES.BUYER_DASHBOARD },
        { label: 'Payment Escrow' },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <WalletConnectButton size="sm" />
          <Button
            variant="outline"
            size="sm"
            onClick={() => void reload()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Refresh
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <WalletAccountSummary
          onOpenConnectModal={() => setWalletModalOpen(true)}
        />

        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            {error}
          </div>
        ) : null}

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner />
          </div>
        ) : (
          <>
            <EscrowStats escrows={escrows} />

            <div className="space-y-3">
              <EscrowFilters
                filters={filters}
                escrows={escrows}
                onChange={setFilters}
              />
              <EscrowTable
                escrows={filteredEscrows}
                onFundEscrow={(record) => setFundingEscrow(record)}
                onReleasePayment={(record) => setReleasingEscrow(record)}
              />
            </div>

            <TransactionHistoryTable transactions={transactions} />
          </>
        )}
      </div>

      <WalletSelectionModal
        isOpen={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
      />

      <FundEscrowModal
        escrow={fundingEscrow}
        isOpen={Boolean(fundingEscrow)}
        onClose={() => setFundingEscrow(null)}
        onCompleted={reload}
      />

      <PaymentReleaseModal
        escrow={releasingEscrow}
        isOpen={Boolean(releasingEscrow)}
        onClose={() => setReleasingEscrow(null)}
        onCompleted={reload}
      />
    </DashboardLayout>
  )
}
