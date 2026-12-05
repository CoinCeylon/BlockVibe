import { RefreshCw } from 'lucide-react'
import { DisclosureNotice } from '../../components/audit/DisclosureNotice'
import { EscrowAuditTable } from '../../components/auditor/transactions/EscrowAuditTable'
import { DashboardLayout } from '../../components/layout'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { ROUTES } from '../../constants/routes'
import { useAuditorOverview } from '../../hooks/useAuditRecords'

export function EscrowTransactionsPage() {
  const { transactions, isLoading, error, reload } = useAuditorOverview()

  return (
    <DashboardLayout
      title="Escrow Transactions Oversight"
      subtitle="Read-only ledger oversight for escrow funding, payment releases, refunds, and failed attempts."
      breadcrumbs={[
        { label: 'Auditor Portal', href: ROUTES.AUDITOR_DASHBOARD },
        { label: 'Escrow Transactions' },
      ]}
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => void reload()}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Refresh
        </Button>
      }
    >
      <div className="space-y-6">
        <DisclosureNotice
          title="Read-Only Settlement Inspection"
          description="Auditors inspect Demo Mode references and genuine Cardano Preprod transaction hashes (when connected) without permissions to fund, release, refund, or modify escrow records."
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
          <EscrowAuditTable transactions={transactions} />
        )}
      </div>
    </DashboardLayout>
  )
}
