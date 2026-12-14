import { ArrowRight, CheckCircle2, Lock, Vault } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  getBuyerEscrowDetailsRoute,
  ROUTES,
} from '../../../constants/routes'
import type { DeliveryRecord } from '../../../types/delivery'
import type { EscrowRecord } from '../../../types/escrow'
import { canReleaseEscrow } from '../../../utils/escrowStateMachine'
import { formatLkr } from '../../../utils/tenderFormatters'
import { formatCardanoPreprodDeposit } from '../../../utils/transactionFormatters'
import { EscrowStatusBadge } from '../../escrow/EscrowStatusBadge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'

interface PaymentAuthorizationCardProps {
  delivery: DeliveryRecord
  escrow: EscrowRecord | null
}

export function PaymentAuthorizationCard({
  delivery,
  escrow,
}: PaymentAuthorizationCardProps) {
  const releaseEligibility = escrow ? canReleaseEscrow(escrow) : null

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Vault className="h-4 w-4 text-[#0F172A]" aria-hidden="true" />
          <h3 className="text-base font-semibold text-[#0F172A]">
            Escrow &amp; Payment Authorization Status
          </h3>
        </div>
        {escrow ? <EscrowStatusBadge status={escrow.status} /> : null}
      </div>

      {!escrow ? (
        <p className="mt-3 text-xs text-[#64748B]">
          Linked escrow record has not been initialized yet. Visit Buyer Payment
          Escrow to manage contract funding.
        </p>
      ) : (
        <div className="mt-4 space-y-3 text-xs">
          <dl className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:grid-cols-3">
            <div>
              <dt className="text-[#64748B]">Escrow Reference</dt>
              <dd className="font-mono font-semibold text-[#0F172A]">
                {escrow.escrowReference}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Procurement Value (LKR)</dt>
              <dd className="font-semibold text-[#0F172A]">
                {formatLkr(escrow.contractAmountLkr)}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Cardano Preprod Escrow (No FX)</dt>
              <dd className="font-semibold text-[#059669]">
                {formatCardanoPreprodDeposit(escrow.settlementAmountTada)}
              </dd>
            </div>
          </dl>

          <div
            className={`flex items-start gap-2.5 rounded-xl border p-3 ${
              releaseEligibility?.allowed
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
            }`}
          >
            {releaseEligibility?.allowed ? (
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]"
                aria-hidden="true"
              />
            ) : (
              <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <div>
              <p className="font-semibold text-[#0F172A]">
                {escrow.status === 'Released'
                  ? 'Payment Settlement Completed'
                  : releaseEligibility?.allowed
                    ? 'Payment Release Eligible for Buyer Authorization'
                    : 'Payment Release Blocked'}
              </p>
              <p className="mt-0.5">
                {escrow.status === 'Released'
                  ? `Settlement completed for ${delivery.deliveryReference}.`
                  : releaseEligibility?.reason}
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <Link
              to={
                escrow
                  ? getBuyerEscrowDetailsRoute(escrow.id)
                  : ROUTES.BUYER_ESCROW
              }
            >
              <Button
                variant={releaseEligibility?.allowed ? 'primary' : 'outline'}
                size="sm"
                rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {releaseEligibility?.allowed
                  ? 'Review & Authorize Settlement in Escrow'
                  : 'Open Escrow Record'}
              </Button>
            </Link>
          </div>
        </div>
      )}
    </Card>
  )
}
