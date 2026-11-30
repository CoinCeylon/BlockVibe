import { ArrowLeft, ShieldAlert, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  DisputeNotice,
  ReportDisputeModal,
} from '../../components/escrow/DisputeNotice'
import { EscrowConditionsCard } from '../../components/escrow/EscrowConditionsCard'
import { EscrowProgressTimeline } from '../../components/escrow/EscrowProgressTimeline'
import { DashboardLayout } from '../../components/layout/DashboardLayout'
import { PaymentDetailsCard } from '../../components/supplier/payments/PaymentDetailsCard'
import { TransactionHistoryTable } from '../../components/transactions/TransactionHistoryTable'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import { ROUTES } from '../../constants/routes'
import { useSupplierPaymentDetails } from '../../hooks/useSupplierPayments'

export function PaymentDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const { escrow, transactions, accessDenied, isLoading, error, reload } =
    useSupplierPaymentDetails(id)
  const [disputeModalOpen, setDisputeModalOpen] = useState(false)

  return (
    <DashboardLayout
      title={
        escrow ? `Payment Escrow ${escrow.escrowReference}` : 'Payment Details'
      }
      subtitle={
        escrow
          ? `${escrow.tenderTitle} • ${escrow.purchasingOrganization}`
          : 'Inspect supplier escrow protection and settlement timeline.'
      }
      breadcrumbs={[
        { label: 'Supplier Dashboard', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'Payments', href: ROUTES.SUPPLIER_PAYMENTS },
        { label: escrow?.escrowReference ?? 'Payment Details' },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to={ROUTES.SUPPLIER_PAYMENTS}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Back to Payments
            </Button>
          </Link>
          {escrow &&
          !escrow.dispute.isDisputed &&
          escrow.status !== 'Released' &&
          escrow.status !== 'Refunded' ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setDisputeModalOpen(true)}
            >
              Report Dispute
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-6">
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            {error}
          </div>
        ) : null}

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner />
          </div>
        ) : accessDenied ? (
          <Card padding="lg" className="border-red-200 bg-red-50/70">
            <div className="flex items-start gap-3">
              <ShieldAlert
                className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Access Restricted
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  You can only view payment escrow records for tenders awarded
                  to your organization.
                </p>
                <Link to={ROUTES.SUPPLIER_PAYMENTS} className="mt-3 inline-block">
                  <Button variant="outline" size="sm">
                    Return to My Payments
                  </Button>
                </Link>
              </div>
            </div>
          </Card>
        ) : !escrow ? (
          <EmptyState
            icon={Wallet}
            title="Payment escrow not found"
            description="Return to Supplier Payments to view your awarded escrow records."
          />
        ) : (
          <>
            <DisputeNotice escrow={escrow} />

            <PaymentDetailsCard escrow={escrow} />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <EscrowProgressTimeline escrow={escrow} />
              <EscrowConditionsCard escrow={escrow} viewerRole="supplier" />
            </div>

            <TransactionHistoryTable
              transactions={transactions}
              title="Escrow Settlement Transactions"
              showFilters={false}
            />
          </>
        )}
      </div>

      <ReportDisputeModal
        escrow={escrow}
        isOpen={disputeModalOpen}
        openedByRole="supplier"
        onClose={() => setDisputeModalOpen(false)}
        onCompleted={reload}
      />
    </DashboardLayout>
  )
}
