import { RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { DashboardLayout } from '../../components/layout/DashboardLayout'
import { SupplierPaymentStats } from '../../components/supplier/payments/SupplierPaymentStats'
import { SupplierPaymentTable } from '../../components/supplier/payments/SupplierPaymentTable'
import { TransactionHistoryTable } from '../../components/transactions/TransactionHistoryTable'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { WalletAccountSummary } from '../../components/wallet/WalletAccountSummary'
import { WalletConnectButton } from '../../components/wallet/WalletConnectButton'
import { WalletSelectionModal } from '../../components/wallet/WalletSelectionModal'
import { ROUTES } from '../../constants/routes'
import { useSupplierPayments } from '../../hooks/useSupplierPayments'

export function PaymentsPage() {
  const { escrows, transactions, isLoading, error, reload } =
    useSupplierPayments()
  const [walletModalOpen, setWalletModalOpen] = useState(false)

  return (
    <DashboardLayout
      title="Payments & Escrow Protection"
      subtitle="Track buyer escrow funding, delivery verification prerequisites, and released contract payouts for your awarded tenders."
      breadcrumbs={[
        { label: 'Supplier Dashboard', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'Payments' },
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
            <SupplierPaymentStats escrows={escrows} />
            <SupplierPaymentTable escrows={escrows} />
            <TransactionHistoryTable
              transactions={transactions}
              title="Supplier Settlement Transactions"
            />
          </>
        )}
      </div>

      <WalletSelectionModal
        isOpen={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
      />
    </DashboardLayout>
  )
}
