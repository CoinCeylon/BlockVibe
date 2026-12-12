import { AlertTriangle, CheckCircle2, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { resetProcurementStoreState } from '../../services/mockProcurementStore'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

interface DemoWalkthroughModalProps {
  isOpen: boolean
  onClose: () => void
}

const DEMO_STEPS = [
  'Login as Buyer (buyer@fairtender.demo) via /login.',
  'Open tender FT-2026-001 (Computer Laboratory Equipment Procurement — 20 laptops, LKR 2,500,000 ceiling).',
  'Close submission window (Demo action), review submitted quotations, and inspect AI Document Analysis.',
  'Review Supplier Verification (simulated Midnight ZK eligibility) and Quotation Integrity checks.',
  'Run Deterministic Tender Evaluation and verify LankaTech Solutions (QT-2026-002, LKR 2,100,000) ranks #1.',
  'Confirm the Contract Award to LankaTech Solutions (disqualified cheaper bid QT-2026-003 cannot win).',
  'Open Buyer Payment Escrow (/buyer/escrow), connect Demo Wallet, and simulate 5 ADA on Cardano Preprod escrow funding (kept separate from LKR value).',
  'Logout and login as winning supplier LankaTech Solutions (supplier2@fairtender.demo).',
  'Open Awarded Contracts (/supplier/contracts) and click Prepare Delivery.',
  'Submit all 20 laptops, warranty details, handover details, and evidence metadata.',
  'Logout and login back as Buyer (buyer@fairtender.demo).',
  'Open Buyer Deliveries (/buyer/deliveries), run Product Inspection, mark mandatory checks Passed, and Accept Delivery.',
  'Navigate to Payment Escrow (/buyer/escrow), review unlocked settlement, and execute Simulate Payment Release.',
  'Login as Supplier (supplier2@fairtender.demo) to verify Completed delivery & Released payment status.',
  'Login as Auditor (auditor@fairtender.demo) to inspect read-only lifecycle logs and generate/export the Audit Report.',
]

export function DemoWalkthroughModal({
  isOpen,
  onClose,
}: DemoWalkthroughModalProps) {
  const { isDemoMode } = useIntegrationMode()
  const [confirmResetOpen, setConfirmResetOpen] = useState(false)
  const [resetSuccess, setResetSuccess] = useState(false)

  if (!isDemoMode) return null

  const handleConfirmReset = () => {
    resetProcurementStoreState()
    setConfirmResetOpen(false)
    setResetSuccess(true)
    window.setTimeout(() => {
      window.location.reload()
    }, 600)
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="UniHack 2026 Competition Demo Guide"
      description="15-step end-to-end showcase for Computer Laboratory Equipment Procurement (FT-2026-001)."
      size="lg"
    >
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <div className="flex items-center gap-2">
            <Badge variant="amber" dot>
              Demo Mode Active
            </Badge>
            <span className="font-medium text-[#0F172A]">
              Shared synthetic store (`localStorage`)
            </span>
          </div>
          {!confirmResetOpen ? (
            <Button
              variant="outline"
              size="sm"
              leftIcon={
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              }
              onClick={() => setConfirmResetOpen(true)}
            >
              Reset Demo Data
            </Button>
          ) : null}
        </div>

        {confirmResetOpen ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-red-900"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                aria-hidden="true"
              />
              <div className="flex-1">
                <p className="font-semibold">Confirm Demo Store Reset</p>
                <p className="mt-0.5">
                  This permanently erases user-created demo tenders, quotations,
                  deliveries, inspections, and simulated escrow transactions and
                  restores initial fixtures.
                </p>
                <div className="mt-2.5 flex gap-2">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={handleConfirmReset}
                  >
                    Yes, Reset Synthetic Data
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmResetOpen(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {resetSuccess ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-[#059669]"
              aria-hidden="true"
            />
            <span>Demo data restored. Reloading view...</span>
          </div>
        ) : null}

        <ol className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {DEMO_STEPS.map((step, index) => (
            <li
              key={step}
              className="flex gap-2.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-[#0F172A]"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-[10px] font-bold text-white">
                {index + 1}
              </span>
              <span className="leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      </div>
    </Modal>
  )
}
