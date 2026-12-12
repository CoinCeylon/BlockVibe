import { ArrowLeft, CheckCircle2, Landmark, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  DisputeNotice,
  ReportDisputeModal,
} from '../../components/escrow/DisputeNotice'
import { BackendEscrowPanel } from '../../components/escrow/BackendEscrowPanel'
import { EscrowConditionsCard } from '../../components/escrow/EscrowConditionsCard'
import { EscrowDetailsCard } from '../../components/escrow/EscrowDetailsCard'
import { EscrowProgressTimeline } from '../../components/escrow/EscrowProgressTimeline'
import { FundEscrowModal } from '../../components/escrow/FundEscrowModal'
import { PaymentReleaseModal } from '../../components/escrow/PaymentReleaseModal'
import { RefundRequestModal } from '../../components/escrow/RefundRequestModal'
import { DashboardLayout } from '../../components/layout/DashboardLayout'
import { TransactionHistoryTable } from '../../components/transactions/TransactionHistoryTable'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import { WalletAccountSummary } from '../../components/wallet/WalletAccountSummary'
import { WalletSelectionModal } from '../../components/wallet/WalletSelectionModal'
import { ROUTES } from '../../constants/routes'
import { useContractEscrow } from '../../hooks/useContractEscrow'
import { useEscrowDetails } from '../../hooks/useEscrows'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { canFundEscrow, canReleaseEscrow } from '../../utils/escrowStateMachine'

export function EscrowDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const { isIntegrationMode } = useIntegrationMode()
  const { escrow, transactions, isLoading, error, reload } = useEscrowDetails(id)
  const {
    summary: backendEscrowSummary,
    isEscrowEndpointEnabled,
    isLoadingStatus: escrowStatusLoading,
    statusError: escrowStatusError,
    isMutating: isEscrowMutating,
    actionError: escrowActionError,
    escrowNotice,
    reloadEscrowStatus,
    executeEscrowAction,
  } = useContractEscrow({ contractId: isIntegrationMode ? (id ?? null) : null })

  const [walletModalOpen, setWalletModalOpen] = useState(false)
  const [fundModalOpen, setFundModalOpen] = useState(false)
  const [releaseModalOpen, setReleaseModalOpen] = useState(false)
  const [refundModalOpen, setRefundModalOpen] = useState(false)
  const [disputeModalOpen, setDisputeModalOpen] = useState(false)

  const fundEligibility = escrow ? canFundEscrow(escrow) : null
  const releaseEligibility = escrow ? canReleaseEscrow(escrow) : null

  return (
    <DashboardLayout
      title={escrow ? `Escrow ${escrow.escrowReference}` : 'Escrow Details'}
      subtitle={
        escrow
          ? `${escrow.tenderTitle} • ${escrow.supplierName}`
          : 'Inspect escrow funding, delivery gate conditions, and settlement transactions.'
      }
      breadcrumbs={[
        { label: 'Buyer Dashboard', href: ROUTES.BUYER_DASHBOARD },
        { label: 'Payment Escrow', href: ROUTES.BUYER_ESCROW },
        { label: escrow?.escrowReference ?? 'Escrow Details' },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to={ROUTES.BUYER_ESCROW}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Back to Escrows
            </Button>
          </Link>
          {escrow && fundEligibility?.allowed ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon={
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              }
              onClick={() => setFundModalOpen(true)}
            >
              Fund Escrow
            </Button>
          ) : null}
          {escrow && releaseEligibility?.allowed ? (
            <Button
              variant="navy"
              size="sm"
              leftIcon={
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              }
              onClick={() => setReleaseModalOpen(true)}
            >
              Release Payment
            </Button>
          ) : null}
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

        {isIntegrationMode ? (
          <BackendEscrowPanel
            contractId={id ?? null}
            summary={backendEscrowSummary}
            isIntegrationMode={isIntegrationMode}
            isEndpointEnabled={isEscrowEndpointEnabled}
            isLoadingStatus={escrowStatusLoading}
            isMutating={isEscrowMutating}
            statusError={escrowStatusError}
            actionError={escrowActionError}
            notice={escrowNotice}
            onRefreshStatus={() => void reloadEscrowStatus()}
            onExecuteAction={(op, ack) => void executeEscrowAction(op, ack)}
          />
        ) : isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner />
          </div>
        ) : !escrow ? (
          <EmptyState
            icon={Landmark}
            title="Escrow record not found"
            description="Return to the Buyer Payment Escrow dashboard to select an awarded contract escrow."
          />
        ) : (
          <>
            <DisputeNotice escrow={escrow} />

            <EscrowDetailsCard escrow={escrow} />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <EscrowProgressTimeline escrow={escrow} />
              <EscrowConditionsCard
                escrow={escrow}
                viewerRole="buyer"
                onRequestRefund={() => setRefundModalOpen(true)}
                onOpenDispute={() => setDisputeModalOpen(true)}
              />
            </div>

            <TransactionHistoryTable
              transactions={transactions}
              title="Escrow Transaction History"
              showFilters={false}
            />
          </>
        )}
      </div>

      <WalletSelectionModal
        isOpen={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
      />

      <FundEscrowModal
        escrow={escrow}
        isOpen={fundModalOpen}
        onClose={() => setFundModalOpen(false)}
        onCompleted={reload}
      />

      <PaymentReleaseModal
        escrow={escrow}
        isOpen={releaseModalOpen}
        onClose={() => setReleaseModalOpen(false)}
        onCompleted={reload}
      />

      <RefundRequestModal
        escrow={escrow}
        isOpen={refundModalOpen}
        onClose={() => setRefundModalOpen(false)}
        onCompleted={reload}
      />

      <ReportDisputeModal
        escrow={escrow}
        isOpen={disputeModalOpen}
        openedByRole="buyer"
        onClose={() => setDisputeModalOpen(false)}
        onCompleted={reload}
      />
    </DashboardLayout>
  )
}
