import type { EscrowLifecycleStage, EscrowRecord, EscrowStatus } from '../types/escrow'

const VALID_ESCROW_TRANSITIONS: Record<EscrowStatus, readonly EscrowStatus[]> = {
  'Awaiting Funding': ['Funding Pending', 'Disputed', 'Failed'],
  'Funding Pending': ['Funded', 'Awaiting Delivery', 'Failed', 'Awaiting Funding'],
  Funded: ['Awaiting Delivery', 'Delivery Confirmed', 'Refund Pending', 'Disputed'],
  'Awaiting Delivery': ['Delivery Confirmed', 'Refund Pending', 'Disputed'],
  'Delivery Confirmed': ['Release Pending', 'Disputed', 'Refund Pending'],
  'Release Pending': ['Released', 'Failed', 'Delivery Confirmed', 'Disputed'],
  Released: [],
  'Refund Pending': ['Refunded', 'Failed', 'Disputed'],
  Refunded: [],
  Disputed: ['Awaiting Delivery', 'Delivery Confirmed', 'Refund Pending'],
  Failed: ['Awaiting Funding', 'Funding Pending', 'Delivery Confirmed', 'Release Pending', 'Refund Pending', 'Disputed'],
}

export interface ActionEligibilityResult {
  allowed: boolean
  reason: string
}

export function canTransitionEscrow(from: EscrowStatus, to: EscrowStatus): boolean {
  if (from === to) return false
  return VALID_ESCROW_TRANSITIONS[from].includes(to)
}

export function assertValidEscrowTransition(from: EscrowStatus, to: EscrowStatus): void {
  if (!canTransitionEscrow(from, to)) {
    throw new Error(`Invalid escrow state transition from "${from}" to "${to}".`)
  }
}

export function canFundEscrow(escrow: EscrowRecord): ActionEligibilityResult {
  if (escrow.dispute.isDisputed || escrow.status === 'Disputed') {
    return {
      allowed: false,
      reason: 'Funding is blocked while an active dispute is open.',
    }
  }
  if (escrow.fundedAt !== null) {
    return {
      allowed: false,
      reason: 'This escrow has already been funded. Duplicate funding is prevented.',
    }
  }
  if (escrow.status === 'Funding Pending') {
    return {
      allowed: false,
      reason: 'A funding transaction is already pending confirmation.',
    }
  }
  if (escrow.status === 'Released' || escrow.status === 'Refunded') {
    return {
      allowed: false,
      reason: `Cannot fund an escrow that is already ${escrow.status.toLowerCase()}.`,
    }
  }
  if (!canTransitionEscrow(escrow.status, 'Funding Pending')) {
    return {
      allowed: false,
      reason: `Escrow status "${escrow.status}" is not eligible for funding.`,
    }
  }
  return { allowed: true, reason: 'Ready for escrow funding.' }
}

export function canReleaseEscrow(escrow: EscrowRecord): ActionEligibilityResult {
  if (escrow.status === 'Released') {
    return {
      allowed: false,
      reason: 'Payment has already been released. Duplicate release is prevented.',
    }
  }
  if (escrow.status === 'Refunded' || escrow.status === 'Refund Pending') {
    return {
      allowed: false,
      reason: 'Cannot release payment because a refund is pending or completed.',
    }
  }
  if (escrow.dispute.isDisputed || escrow.status === 'Disputed') {
    return {
      allowed: false,
      reason: 'Payment release is blocked while the escrow is under dispute.',
    }
  }
  if (!escrow.fundedAt) {
    return {
      allowed: false,
      reason: 'Escrow must be funded before payment can be released.',
    }
  }
  if (escrow.status === 'Release Pending') {
    return {
      allowed: false,
      reason: 'A payment release transaction is already pending confirmation.',
    }
  }
  if (escrow.deliveryStatus !== 'Confirmed') {
    return {
      allowed: false,
      reason:
        'Delivery confirmation is required before funds can be released to the supplier.',
    }
  }
  if (!canTransitionEscrow(escrow.status, 'Release Pending')) {
    return {
      allowed: false,
      reason: `Escrow status "${escrow.status}" cannot initiate payment release.`,
    }
  }
  return { allowed: true, reason: 'Delivery confirmed and ready for payment release.' }
}

export function canRequestRefund(escrow: EscrowRecord): ActionEligibilityResult {
  if (escrow.status === 'Released' || escrow.releasedAt !== null) {
    return {
      allowed: false,
      reason: 'Released payments cannot be refunded.',
    }
  }
  if (escrow.status === 'Refunded') {
    return {
      allowed: false,
      reason: 'This escrow has already been refunded.',
    }
  }
  if (escrow.status === 'Refund Pending') {
    return {
      allowed: false,
      reason: 'A refund request is already pending.',
    }
  }
  if (!escrow.fundedAt) {
    return {
      allowed: false,
      reason: 'Only funded escrows hold funds eligible for refund.',
    }
  }
  if (!escrow.refundEligibility.eligible) {
    return {
      allowed: false,
      reason: escrow.refundEligibility.reason,
    }
  }
  if (!canTransitionEscrow(escrow.status, 'Refund Pending')) {
    return {
      allowed: false,
      reason: `Escrow status "${escrow.status}" cannot initiate a refund.`,
    }
  }
  return { allowed: true, reason: 'Eligible for buyer refund request.' }
}

export function canOpenDispute(escrow: EscrowRecord): ActionEligibilityResult {
  if (escrow.status === 'Released' || escrow.status === 'Refunded') {
    return {
      allowed: false,
      reason: `Cannot open a dispute after escrow is ${escrow.status.toLowerCase()}.`,
    }
  }
  if (escrow.dispute.isDisputed || escrow.status === 'Disputed') {
    return {
      allowed: false,
      reason: 'A dispute is already active on this escrow.',
    }
  }
  return { allowed: true, reason: 'Eligible to raise a dispute freeze.' }
}

export function buildEscrowLifecycleStages(escrow: EscrowRecord): EscrowLifecycleStage[] {
  const fundingSubmitted = Boolean(
    escrow.fundingWalletProvider &&
      (escrow.status === 'Funding Pending' ||
        escrow.fundedAt !== null ||
        escrow.status === 'Failed'),
  )
  const fundingConfirmed = escrow.fundedAt !== null
  const deliveryConfirmed = escrow.deliveryStatus === 'Confirmed'
  const releaseSubmitted = Boolean(
    escrow.status === 'Release Pending' || escrow.releasedAt !== null,
  )
  const paymentReleased = escrow.status === 'Released'

  return [
    {
      key: 'contract_awarded',
      label: 'Contract Awarded',
      description: `${escrow.contractReference} awarded to ${escrow.supplierName}.`,
      completed: true,
      timestamp: escrow.createdAt,
    },
    {
      key: 'escrow_created',
      label: 'Escrow Record Created',
      description: `${escrow.escrowReference} initialized (${escrow.settlementAmountTada} tADA test settlement).`,
      completed: true,
      timestamp: escrow.createdAt,
    },
    {
      key: 'funding_submitted',
      label: 'Funding Submitted',
      description: fundingSubmitted
        ? 'Funding authorization submitted from connected wallet.'
        : 'Awaiting buyer wallet authorization.',
      completed: fundingSubmitted,
      timestamp: fundingConfirmed ? escrow.fundedAt : null,
    },
    {
      key: 'funding_confirmed',
      label: 'Funding Confirmed',
      description: fundingConfirmed
        ? `Escrow funded with ${escrow.settlementAmountTada} tADA.`
        : 'Pending funding confirmation.',
      completed: fundingConfirmed,
      timestamp: escrow.fundedAt,
    },
    {
      key: 'awaiting_delivery',
      label: 'Delivery Awaiting Confirmation',
      description: fundingConfirmed
        ? 'Supplier fulfillment in progress; release remains locked until delivery confirmation.'
        : 'Starts once escrow funding is confirmed.',
      completed: fundingConfirmed,
      timestamp: escrow.fundedAt,
    },
    {
      key: 'delivery_confirmed',
      label: 'Delivery Confirmed',
      description: deliveryConfirmed
        ? `Confirmed${escrow.deliveryConfirmationSource ? ` via ${escrow.deliveryConfirmationSource}` : ''}.`
        : 'Awaiting Phase 9 delivery confirmation (or Phase 8 test fixture).',
      completed: deliveryConfirmed,
      timestamp: escrow.deliveryConfirmedAt,
    },
    {
      key: 'release_submitted',
      label: 'Release Submitted',
      description: releaseSubmitted
        ? 'Payout release submitted to settlement adapter.'
        : 'Blocked until delivery is confirmed and undisputed.',
      completed: releaseSubmitted,
      timestamp: paymentReleased ? escrow.releasedAt : null,
    },
    {
      key: 'payment_released',
      label: 'Payment Released',
      description: paymentReleased
        ? `Settlement released to ${escrow.supplierName}.`
        : escrow.status === 'Refunded'
          ? 'Escrow refunded to buyer; payment was not released.'
          : 'Awaiting final settlement confirmation.',
      completed: paymentReleased,
      timestamp: escrow.releasedAt,
    },
  ]
}
