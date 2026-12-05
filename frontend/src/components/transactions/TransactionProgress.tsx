import { AlertCircle, CheckCircle2, Clock, Loader2 } from 'lucide-react'
import type { TransactionFlowStatus } from '../../types/transaction'

interface TransactionProgressProps {
  status: TransactionFlowStatus
  isDemoTransaction: boolean
  errorMessage?: string | null
}

const FLOW_STEPS: TransactionFlowStatus[] = [
  'Awaiting Wallet Approval',
  'Submitting',
  'Submitted',
  'Confirming',
  'Confirmed',
]

export function TransactionProgress({
  status,
  isDemoTransaction,
  errorMessage,
}: TransactionProgressProps) {
  const isErrorState =
    status === 'User Rejected' ||
    status === 'Failed' ||
    status === 'Confirmation Timeout'

  const activeIndex = isErrorState
    ? status === 'User Rejected'
      ? 0
      : 3
    : FLOW_STEPS.indexOf(status)

  return (
    <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-[#0F172A]">
          Transaction Execution Progress
        </span>
        <span className="text-[#64748B]">
          {isDemoTransaction ? 'Demo Simulation' : 'Cardano Preprod Testnet'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {FLOW_STEPS.map((label, idx) => {
          const isComplete = !isErrorState && idx <= activeIndex
          const isFailedStep = isErrorState && idx === activeIndex
          return (
            <div
              key={label}
              className={`rounded-lg border p-2 text-[11px] ${
                isFailedStep
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : isComplete
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-[#E2E8F0] bg-white text-[#64748B]'
              }`}
            >
              <div className="flex items-center gap-1 font-semibold">
                {isFailedStep ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : isComplete ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : status === label ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{label}</span>
              </div>
            </div>
          )
        })}
      </div>

      {errorMessage ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span className="font-semibold">{status}: </span>
          {errorMessage}
        </div>
      ) : null}
    </div>
  )
}
