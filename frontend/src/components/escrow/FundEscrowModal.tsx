import { AlertTriangle, CheckCircle2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useEscrowFunding } from '../../hooks/useEscrowFunding'
import { useWallet } from '../../hooks/useWallet'
import type { FundingSimulationOutcome } from '../../services/escrowService'
import type { EscrowRecord } from '../../types/escrow'
import { formatLkr } from '../../utils/tenderFormatters'
import {
  formatCardanoPreprodDeposit,
  formatTada,
} from '../../utils/transactionFormatters'
import { ExplorerLink } from '../transactions/ExplorerLink'
import { TransactionProgress } from '../transactions/TransactionProgress'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { WalletSelectionModal } from '../wallet/WalletSelectionModal'
import { FundingReview } from './FundingReview'

interface FundEscrowModalProps {
  escrow: EscrowRecord | null
  isOpen: boolean
  onClose: () => void
  onCompleted: () => Promise<void> | void
}

export function FundEscrowModal({
  escrow,
  isOpen,
  onClose,
  onCompleted,
}: FundEscrowModalProps) {
  const { wallet } = useWallet()
  const {
    step,
    setStep,
    prepared,
    isPreparing,
    isSubmitting,
    resultTransaction,
    error,
    reset,
    prepare,
    submit,
  } = useEscrowFunding()

  const [walletModalOpen, setWalletModalOpen] = useState(false)
  const [simOutcome, setSimOutcome] =
    useState<FundingSimulationOutcome>('confirmed')

  if (!escrow) return null

  const handleClose = () => {
    reset()
    onClose()
  }

  const handleProceedToSettlement = async () => {
    await prepare(escrow.id)
  }

  const handleConfirmFunding = async () => {
    const response = await submit(escrow.id, simOutcome)
    if (response) {
      await onCompleted()
    }
  }

  const steps: Array<{ id: typeof step; label: string }> = [
    { id: 'review-contract', label: '1. Review Contract' },
    { id: 'review-settlement', label: '2. Settlement Summary' },
    { id: 'confirm', label: '3. Confirm Funding' },
    { id: 'status', label: '4. Status' },
  ]

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={handleClose}
        title={`Fund Payment Escrow — ${escrow.escrowReference}`}
        description="Authorize escrow funding cleanly with explicit wallet verification and delivery-locked settlement terms."
        size="lg"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {steps.map((s) => (
              <div
                key={s.id}
                className={`rounded-lg border px-2.5 py-1.5 text-center text-[11px] font-semibold ${
                  step === s.id
                    ? 'border-[#0F172A] bg-[#0F172A] text-white'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
                }`}
              >
                {s.label}
              </div>
            ))}
          </div>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">Escrow Funding Check</p>
                <p className="mt-0.5">{error}</p>
              </div>
            </div>
          ) : null}

          {step === 'review-contract' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                <p className="font-semibold text-[#0F172A]">
                  Awarded Contract Details
                </p>
                <dl className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <dt className="text-[#64748B]">Tender</dt>
                    <dd className="font-medium text-[#0F172A]">
                      {escrow.tenderReference} — {escrow.tenderTitle}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Awarded Supplier</dt>
                    <dd className="font-medium text-[#0F172A]">
                      {escrow.supplierName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Procurement Value (LKR)</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatLkr(escrow.contractAmountLkr)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Cardano Preprod Demo Escrow</dt>
                    <dd className="font-semibold text-[#059669]">
                      {formatCardanoPreprodDeposit(escrow.settlementAmountTada)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <Wallet className="h-4 w-4 text-[#0F172A]" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-[#0F172A]">
                      {wallet.status === 'Connected'
                        ? `${wallet.providerName} (${wallet.network})`
                        : 'No Wallet Connected'}
                    </p>
                    <p className="text-[#64748B]">
                      {wallet.status === 'Connected'
                        ? `Available: ${wallet.balanceTada !== null ? formatTada(wallet.balanceTada) : 'Preprod synced'}`
                        : 'Connect Demo Wallet to continue simulated escrow funding.'}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setWalletModalOpen(true)}
                >
                  {wallet.status === 'Connected'
                    ? 'Switch Wallet'
                    : 'Connect Wallet'}
                </Button>
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={handleClose}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={isPreparing}
                  onClick={() => void handleProceedToSettlement()}
                >
                  Continue to Settlement Summary
                </Button>
              </div>
            </div>
          ) : null}

          {step === 'review-settlement' && prepared ? (
            <div className="space-y-4">
              <FundingReview summary={prepared} mode="funding" />
              <div className="flex justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setStep('review-contract')}
                >
                  Back
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setStep('confirm')}
                >
                  Proceed to Confirmation
                </Button>
              </div>
            </div>
          ) : null}

          {step === 'confirm' && prepared ? (
            <div className="space-y-4">
              <FundingReview summary={prepared} mode="funding" />

              <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                <p className="font-semibold text-[#0F172A]">
                  Demo Execution Outcome Selector
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  Choose whether this Demo Mode authorization confirms or
                  simulates rejection/timeout/failure so retry safeguards can be
                  verified.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(
                    [
                      ['confirmed', 'Confirm Funding (Success)'],
                      ['rejected', 'Simulate User Rejected'],
                      ['timeout', 'Simulate Timeout'],
                      ['failed', 'Simulate Failed'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSimOutcome(val)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        simOutcome === val
                          ? 'border-[#0F172A] bg-[#0F172A] text-white'
                          : 'border-[#E2E8F0] bg-white text-[#64748B]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setStep('review-settlement')}
                >
                  Back
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={isSubmitting}
                  onClick={() => void handleConfirmFunding()}
                >
                  Simulate Funding ({formatTada(prepared.settlementAmountTada)})
                </Button>
              </div>
            </div>
          ) : null}

          {step === 'status' && resultTransaction ? (
            <div className="space-y-4">
              <TransactionProgress
                status={resultTransaction.status}
                isDemoTransaction={resultTransaction.isDemoTransaction}
                errorMessage={resultTransaction.errorMessage}
              />

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className={`h-4 w-4 ${
                      resultTransaction.status === 'Confirmed'
                        ? 'text-[#059669]'
                        : 'text-amber-600'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-medium text-[#0F172A]">
                    {resultTransaction.summary}
                  </span>
                </div>
                <ExplorerLink
                  onChainTxHash={resultTransaction.onChainTxHash}
                  demoReference={resultTransaction.demoReference}
                  network={resultTransaction.network}
                  isDemoTransaction={resultTransaction.isDemoTransaction}
                />
              </div>

              <div className="flex justify-end gap-2">
                {resultTransaction.status !== 'Confirmed' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setStep('confirm')}
                  >
                    Retry Funding
                  </Button>
                ) : null}
                <Button variant="navy" size="sm" onClick={handleClose}>
                  Done
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </Modal>

      <WalletSelectionModal
        isOpen={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
      />
    </>
  )
}
