import { CheckCircle2, FlaskConical, Lock, ShieldAlert, Unlock } from 'lucide-react'
import type { EscrowRecord } from '../../types/escrow'
import {
  canReleaseEscrow,
  canRequestRefund,
} from '../../utils/escrowStateMachine'
import { formatDateTime } from '../../utils/tenderFormatters'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

interface EscrowConditionsCardProps {
  escrow: EscrowRecord
  isApplyingDeliveryFixture?: boolean
  onApplySyntheticDeliveryFixture?: () => void
  onOpenDispute?: () => void
  onRequestRefund?: () => void
  viewerRole: 'buyer' | 'supplier'
}

export function EscrowConditionsCard({
  escrow,
  isApplyingDeliveryFixture = false,
  onApplySyntheticDeliveryFixture,
  onOpenDispute,
  onRequestRefund,
  viewerRole,
}: EscrowConditionsCardProps) {
  const releaseCheck = canReleaseEscrow(escrow)
  const refundCheck = canRequestRefund(escrow)
  const canApplyFixture =
    viewerRole === 'buyer' &&
    Boolean(escrow.fundedAt) &&
    escrow.deliveryStatus !== 'Confirmed' &&
    !escrow.dispute.isDisputed &&
    escrow.status !== 'Released' &&
    escrow.status !== 'Refunded'

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-[#0F172A]">
          Escrow Rules & Settlement Conditions
        </h3>
        <Badge variant={releaseCheck.allowed ? 'emerald' : 'amber'}>
          {releaseCheck.allowed ? 'Release Unlocked' : 'Release Locked'}
        </Badge>
      </div>

      <div className="mt-4 space-y-3 text-xs">
        <div className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          {escrow.deliveryStatus === 'Confirmed' ? (
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]"
              aria-hidden="true"
            />
          ) : (
            <Lock
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              aria-hidden="true"
            />
          )}
          <div>
            <p className="font-semibold text-[#0F172A]">
              Delivery Confirmation Prerequisite
            </p>
            <p className="mt-0.5 text-[#64748B]">
              {escrow.deliveryStatus === 'Confirmed'
                ? `Delivery confirmed (${escrow.deliveryConfirmationSource ?? 'Confirmed'}) on ${formatDateTime(escrow.deliveryConfirmedAt ?? escrow.updatedAt)}.`
                : 'Supplier payout release stays strictly blocked until delivery confirmation is received from the Delivery module.'}
            </p>
            {escrow.deliveryConfirmationNote ? (
              <p className="mt-1 text-[11px] text-[#0F172A]">
                Note: {escrow.deliveryConfirmationNote}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          {escrow.dispute.isDisputed ? (
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
              aria-hidden="true"
            />
          ) : (
            <Unlock
              className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]"
              aria-hidden="true"
            />
          )}
          <div>
            <p className="font-semibold text-[#0F172A]">Dispute & Refund Protection</p>
            <p className="mt-0.5 text-[#64748B]">
              {escrow.dispute.isDisputed
                ? `Active dispute freeze: ${escrow.dispute.reason}`
                : escrow.refundEligibility.reason}
            </p>
          </div>
        </div>
      </div>

      {canApplyFixture && onApplySyntheticDeliveryFixture ? (
        <div className="mt-4 rounded-xl border border-dashed border-blue-300 bg-blue-50/70 p-3 text-xs">
          <div className="flex items-start gap-2">
            <FlaskConical
              className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]"
              aria-hidden="true"
            />
            <div className="flex-1">
              <p className="font-semibold text-[#0F172A]">
                Phase 8 Synthetic Delivery Confirmation Fixture (Testing Only)
              </p>
              <p className="mt-0.5 text-[#64748B]">
                Full delivery tracking is scheduled for Phase 9. Use this explicit
                test fixture only to simulate delivery confirmation and test
                Phase 8 payment release.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-2.5"
                isLoading={isApplyingDeliveryFixture}
                onClick={onApplySyntheticDeliveryFixture}
              >
                Apply Phase 8 Synthetic Delivery Fixture
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {viewerRole === 'buyer' &&
      (refundCheck.allowed ||
        (escrow.status !== 'Released' &&
          escrow.status !== 'Refunded' &&
          !escrow.dispute.isDisputed)) ? (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-3">
          {refundCheck.allowed && onRequestRefund ? (
            <Button variant="outline" size="sm" onClick={onRequestRefund}>
              Request Refund
            </Button>
          ) : null}
          {!escrow.dispute.isDisputed &&
          escrow.status !== 'Released' &&
          escrow.status !== 'Refunded' &&
          onOpenDispute ? (
            <Button variant="ghost" size="sm" onClick={onOpenDispute}>
              Report Dispute
            </Button>
          ) : null}
        </div>
      ) : null}
    </Card>
  )
}
