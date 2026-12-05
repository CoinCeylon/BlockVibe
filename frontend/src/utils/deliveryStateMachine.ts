import type {
  DeliveryLifecycleStage,
  DeliveryRecord,
  DeliveryStatus,
} from '../types/delivery'
import type { EscrowRecord } from '../types/escrow'
import type { TenderStatus } from '../types/procurement'

const VALID_DELIVERY_TRANSITIONS: Record<
  DeliveryStatus,
  readonly DeliveryStatus[]
> = {
  'Awaiting Preparation': ['Preparing', 'Draft', 'Submitted', 'Awaiting Inspection'],
  Preparing: ['Draft', 'Submitted', 'Awaiting Inspection'],
  Draft: ['Preparing', 'Submitted', 'Awaiting Inspection'],
  Submitted: ['Awaiting Inspection', 'Under Inspection'],
  'Awaiting Inspection': ['Under Inspection', 'Disputed'],
  'Under Inspection': ['Accepted', 'Rejected', 'Correction Required', 'Disputed'],
  'Correction Required': ['Draft', 'Submitted', 'Awaiting Inspection', 'Disputed'],
  Rejected: ['Draft', 'Submitted', 'Awaiting Inspection', 'Disputed'],
  Accepted: ['Completed', 'Disputed'],
  Completed: [],
  Disputed: ['Under Inspection', 'Correction Required', 'Rejected', 'Accepted'],
}

export function canTransitionDelivery(
  from: DeliveryStatus,
  to: DeliveryStatus,
): boolean {
  if (from === to) return false
  return VALID_DELIVERY_TRANSITIONS[from].includes(to)
}

export function assertValidDeliveryTransition(
  from: DeliveryStatus,
  to: DeliveryStatus,
): void {
  if (!canTransitionDelivery(from, to)) {
    throw new Error(
      `Invalid delivery status transition from "${from}" to "${to}".`,
    )
  }
}

export function canCreateDeliveryForContract(tenderStatus: TenderStatus): {
  allowed: boolean
  reason: string
} {
  if (tenderStatus !== 'Awarded' && tenderStatus !== 'Completed') {
    return {
      allowed: false,
      reason: 'Deliveries can only be prepared for awarded contracts.',
    }
  }
  return { allowed: true, reason: 'Eligible for delivery preparation.' }
}

export function canSubmitDelivery(delivery: DeliveryRecord): {
  allowed: boolean
  reason: string
} {
  if (delivery.status === 'Accepted' || delivery.status === 'Completed') {
    return {
      allowed: false,
      reason: 'Accepted or completed deliveries cannot be modified or resubmitted.',
    }
  }
  if (
    delivery.status === 'Submitted' ||
    delivery.status === 'Awaiting Inspection' ||
    delivery.status === 'Under Inspection'
  ) {
    return {
      allowed: false,
      reason:
        'An active delivery submission is already pending buyer inspection.',
    }
  }
  return { allowed: true, reason: 'Delivery is ready for submission.' }
}

export function canStartInspection(delivery: DeliveryRecord): {
  allowed: boolean
  reason: string
} {
  if (
    delivery.status === 'Submitted' ||
    delivery.status === 'Awaiting Inspection' ||
    delivery.status === 'Under Inspection'
  ) {
    return { allowed: true, reason: 'Inspection can proceed.' }
  }
  return {
    allowed: false,
    reason: `Inspection cannot begin while delivery status is "${delivery.status}".`,
  }
}

export function buildDeliveryLifecycleStages(
  delivery: DeliveryRecord,
  escrow: EscrowRecord | null,
): DeliveryLifecycleStage[] {
  const escrowFunded = Boolean(escrow?.fundedAt)
  const deliveryPrepared =
    delivery.status !== 'Awaiting Preparation' || delivery.items.length > 0
  const deliverySubmitted = Boolean(delivery.submittedAt)
  const inspectionStarted = Boolean(
    delivery.inspectedAt ||
      delivery.status === 'Under Inspection' ||
      delivery.status === 'Accepted' ||
      delivery.status === 'Rejected' ||
      delivery.status === 'Correction Required' ||
      delivery.status === 'Completed',
  )
  const decisionReached = Boolean(delivery.acceptedAt || delivery.rejectedAt)
  const isRejectedOrCorrection =
    delivery.status === 'Rejected' || delivery.status === 'Correction Required'
  const paymentAuthorized = Boolean(
    delivery.acceptedAt &&
      escrowFunded &&
      escrow?.deliveryStatus === 'Confirmed',
  )
  const paymentReleased = escrow?.status === 'Released'
  const contractCompleted =
    delivery.status === 'Completed' ||
    (Boolean(delivery.acceptedAt) && paymentReleased)

  return [
    {
      key: 'contract_awarded',
      label: 'Contract Awarded',
      description: `${delivery.contractReference} awarded to ${delivery.supplierName}.`,
      completed: true,
      timestamp: delivery.createdAt,
    },
    {
      key: 'escrow_funded',
      label: 'Escrow Funding Confirmed',
      description: escrowFunded
        ? `Buyer funded ${escrow?.escrowReference ?? 'escrow'}.`
        : 'Awaiting buyer escrow funding.',
      completed: escrowFunded,
      timestamp: escrow?.fundedAt ?? null,
    },
    {
      key: 'delivery_prepared',
      label: 'Delivery Prepared',
      description: deliveryPrepared
        ? 'Supplier preparing items and supporting handover documentation.'
        : 'Pending supplier delivery preparation.',
      completed: deliveryPrepared,
      timestamp: delivery.createdAt,
    },
    {
      key: 'delivery_submitted',
      label: 'Delivery Submitted',
      description: deliverySubmitted
        ? `Submitted (${delivery.deliveryReference}) for buyer inspection.`
        : 'Awaiting supplier delivery submission.',
      completed: deliverySubmitted,
      timestamp: delivery.submittedAt,
    },
    {
      key: 'inspection_started',
      label: 'Inspection Started',
      description: inspectionStarted
        ? 'Buyer inspection checklist opened.'
        : 'Awaiting buyer inspection.',
      completed: inspectionStarted,
      timestamp: delivery.inspectedAt,
    },
    {
      key: 'delivery_decision',
      label: isRejectedOrCorrection
        ? delivery.status === 'Rejected'
          ? 'Delivery Rejected'
          : 'Correction Requested'
        : 'Delivery Accepted',
      description: delivery.acceptedAt
        ? `Accepted by ${delivery.acceptedBy ?? 'Buyer'}.`
        : isRejectedOrCorrection
          ? delivery.rejectionReason || 'Resubmission requested by buyer.'
          : 'Awaiting human inspection decision.',
      completed: decisionReached,
      isWarning: isRejectedOrCorrection,
      timestamp: delivery.acceptedAt ?? delivery.rejectedAt,
    },
    {
      key: 'payment_authorized',
      label: 'Payment Release Unlocked',
      description: paymentAuthorized
        ? 'Escrow delivery condition satisfied; buyer can review and release payout.'
        : 'Blocked until delivery acceptance and escrow funding are both satisfied.',
      completed: paymentAuthorized,
      timestamp: delivery.acceptedAt,
    },
    {
      key: 'payment_released',
      label: 'Payment Released',
      description: paymentReleased
        ? 'Settlement released via escrow module.'
        : 'Pending buyer authorization in Payment Escrow.',
      completed: paymentReleased,
      timestamp: escrow?.releasedAt ?? null,
    },
    {
      key: 'contract_completed',
      label: 'Contract Completed',
      description: contractCompleted
        ? 'Delivery accepted and contract settlement finalized.'
        : 'Finalizes once settlement completes.',
      completed: contractCompleted,
      timestamp: contractCompleted
        ? (escrow?.releasedAt ?? delivery.acceptedAt)
        : null,
    },
  ]
}
