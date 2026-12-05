import type { EscrowRecord } from '../types/escrow'
import type { ProcurementActivityItem } from '../types/procurement'
import type { EscrowTransactionRecord, TransactionFlowStatus } from '../types/transaction'
import type { ConnectedWalletState } from '../types/wallet'
import {
  assertValidEscrowTransition,
  canFundEscrow,
  canOpenDispute,
  canReleaseEscrow,
  canRequestRefund,
} from '../utils/escrowStateMachine'
import {
  validateTextReason,
  validateWalletForEscrowAction,
} from '../utils/paymentValidation'
import type {
  EscrowActionResponse,
  EscrowAdapter,
  FundingSimulationOutcome,
  PreparedTransactionSummary,
} from './escrowService'
import {
  getProcurementStoreState,
  updateProcurementStoreState,
} from './mockProcurementStore'
import { walletService } from './mockWalletService'

function simulateDelay(ms = 240): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function nextDemoTransactionRef(existingCount: number): string {
  const num = existingCount + 1
  return `TX-DEMO-${String(num).padStart(3, '0')}`
}

function toTransactionFlowStatus(
  outcome: FundingSimulationOutcome,
): TransactionFlowStatus {
  switch (outcome) {
    case 'confirmed':
      return 'Confirmed'
    case 'rejected':
      return 'User Rejected'
    case 'timeout':
      return 'Confirmation Timeout'
    case 'failed':
      return 'Failed'
  }
}

class MockEscrowAdapter implements EscrowAdapter {
  async getEscrows(): Promise<EscrowRecord[]> {
    await simulateDelay(140)
    const { escrows } = getProcurementStoreState()
    return [...escrows].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )
  }

  async getEscrowById(escrowId: string): Promise<EscrowRecord | null> {
    await simulateDelay(120)
    const { escrows } = getProcurementStoreState()
    return escrows.find((e) => e.id === escrowId) ?? null
  }

  async getSupplierEscrows(supplierId: string): Promise<EscrowRecord[]> {
    await simulateDelay(140)
    const { escrows } = getProcurementStoreState()
    return escrows
      .filter((e) => e.supplierId === supplierId)
      .sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      )
  }

  async getSupplierEscrowById(
    escrowId: string,
    supplierId: string,
  ): Promise<{ escrow: EscrowRecord | null; accessDenied: boolean }> {
    await simulateDelay(120)
    const { escrows } = getProcurementStoreState()
    const escrow = escrows.find((e) => e.id === escrowId)
    if (!escrow) {
      return { escrow: null, accessDenied: false }
    }
    if (escrow.supplierId !== supplierId) {
      return { escrow: null, accessDenied: true }
    }
    return { escrow, accessDenied: false }
  }

  async prepareFundingTransaction(
    escrowId: string,
    wallet: ConnectedWalletState,
  ): Promise<PreparedTransactionSummary> {
    await simulateDelay(160)
    const { escrows } = getProcurementStoreState()
    const escrow = escrows.find((e) => e.id === escrowId)
    if (!escrow) {
      throw new Error('Escrow record not found.')
    }

    const eligibility = canFundEscrow(escrow)
    if (!eligibility.allowed) {
      throw new Error(eligibility.reason)
    }

    const walletCheck = validateWalletForEscrowAction(
      wallet,
      escrow.settlementAmountTada,
      escrow.estimatedNetworkFeeTada,
      escrow.network,
      { requireSufficientBalance: wallet.isDemoWallet },
    )
    if (!walletCheck.valid) {
      throw new Error(walletCheck.reason)
    }

    if (!wallet.isDemoWallet && wallet.mode === 'cip30') {
      throw new Error(
        'Live Cardano Preprod smart contract transaction submission requires backend/blockchain validator integration (Phase 8 frontend only executes Demo Mode transactions directly).',
      )
    }

    return {
      escrowId: escrow.id,
      escrowReference: escrow.escrowReference,
      contractReference: escrow.contractReference,
      tenderTitle: escrow.tenderTitle,
      supplierName: escrow.supplierName,
      contractAmountLkr: escrow.contractAmountLkr,
      settlementAmountTada: escrow.settlementAmountTada,
      estimatedFeeTada: escrow.estimatedNetworkFeeTada,
      totalDebitedTada: Number(
        (escrow.settlementAmountTada + escrow.estimatedNetworkFeeTada).toFixed(2),
      ),
      network: wallet.network,
      walletProviderName: wallet.providerName ?? 'Demo Wallet (Simulated)',
      walletAddress: wallet.address ?? 'demo-wallet-local',
      isDemoTransaction: wallet.isDemoWallet,
    }
  }

  async submitFundingTransaction(
    escrowId: string,
    wallet: ConnectedWalletState,
    actorName: string,
    simulateOutcome: FundingSimulationOutcome = 'confirmed',
  ): Promise<EscrowActionResponse> {
    const summary = await this.prepareFundingTransaction(escrowId, wallet)
    await simulateDelay(380)

    const now = new Date().toISOString()
    let updatedEscrow: EscrowRecord | null = null
    let createdTx: EscrowTransactionRecord | null = null

    updateProcurementStoreState((prev) => {
      const current = prev.escrows.find((e) => e.id === escrowId)
      if (!current) {
        throw new Error('Escrow record not found.')
      }

      const eligibility = canFundEscrow(current)
      if (!eligibility.allowed) {
        throw new Error(eligibility.reason)
      }

      const demoRef = nextDemoTransactionRef(prev.transactions.length)
      const flowStatus = toTransactionFlowStatus(simulateOutcome)
      const isConfirmed = simulateOutcome === 'confirmed'
      const nextEscrowStatus = isConfirmed
        ? ('Funded' as const)
        : simulateOutcome === 'rejected'
          ? current.status
          : ('Failed' as const)

      if (nextEscrowStatus !== current.status) {
        assertValidEscrowTransition(current.status, 'Funding Pending')
        assertValidEscrowTransition('Funding Pending', nextEscrowStatus)
      }

      const txError =
        simulateOutcome === 'rejected'
          ? 'Wallet authorization declined by user in confirmation dialog.'
          : simulateOutcome === 'timeout'
            ? 'Demo confirmation timer exceeded; transaction can be retried.'
            : simulateOutcome === 'failed'
              ? 'Simulated transaction build/submission failure.'
              : null

      const nextTx: EscrowTransactionRecord = {
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        demoReference: demoRef,
        escrowId: current.id,
        escrowReference: current.escrowReference,
        contractReference: current.contractReference,
        tenderId: current.tenderId,
        tenderReference: current.tenderReference,
        tenderTitle: current.tenderTitle,
        supplierId: current.supplierId,
        supplierName: current.supplierName,
        category: 'Escrow Funding',
        status: flowStatus,
        network: summary.network,
        isDemoTransaction: summary.isDemoTransaction,
        amountTada: summary.settlementAmountTada,
        networkFeeTada: isConfirmed ? summary.estimatedFeeTada : 0,
        walletProvider: wallet.providerId,
        walletAddress: wallet.address,
        onChainTxHash: null,
        createdAt: now,
        submittedAt: simulateOutcome === 'rejected' ? null : now,
        confirmedAt: isConfirmed ? now : null,
        errorMessage: txError,
        summary: isConfirmed
          ? `Demo escrow funding confirmed (${summary.settlementAmountTada} tADA) via ${summary.walletProviderName}.`
          : `Escrow funding ${flowStatus.toLowerCase()} for ${current.escrowReference}.`,
      }

      const nextEscrow: EscrowRecord = {
        ...current,
        status: nextEscrowStatus,
        updatedAt: now,
        fundedAt: isConfirmed ? now : current.fundedAt,
        fundingWalletProvider: isConfirmed ? wallet.providerId : current.fundingWalletProvider,
        fundingWalletAddress: isConfirmed ? wallet.address : current.fundingWalletAddress,
        latestDemoRef: demoRef,
        lastError: txError,
        refundEligibility: isConfirmed
          ? {
              eligible: true,
              reason:
                'Buyer refund may be requested prior to delivery confirmation and payment release.',
              deadlineAt: new Date(
                Date.now() + 14 * 24 * 60 * 60 * 1000,
              ).toISOString(),
            }
          : current.refundEligibility,
      }

      const activity: ProcurementActivityItem = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tenderId: current.tenderId,
        tenderReference: current.tenderReference,
        type: 'escrow_updated',
        title: isConfirmed
          ? 'Escrow funded (Demo Mode)'
          : `Escrow funding ${flowStatus.toLowerCase()}`,
        description: `${current.escrowReference} (${summary.settlementAmountTada} tADA test settlement) — ${flowStatus}.`,
        timestamp: now,
        actorLabel: actorName,
      }

      updatedEscrow = nextEscrow
      createdTx = nextTx

      return {
        ...prev,
        escrows: prev.escrows.map((e) => (e.id === escrowId ? nextEscrow : e)),
        deliveries: prev.deliveries.map((d) =>
          d.tenderId === current.tenderId
            ? { ...d, escrowId: current.id, paymentStatus: nextEscrowStatus }
            : d,
        ),
        tenders: isConfirmed
          ? prev.tenders.map((t) =>
              t.id === current.tenderId
                ? { ...t, progress: { ...t.progress, paymentSecured: true } }
                : t,
            )
          : prev.tenders,
        transactions: [nextTx, ...prev.transactions],
        activities: [activity, ...prev.activities],
        auditRecords: isConfirmed
          ? [
              {
                id: `aud-${Date.now()}-fund`,
                tenderId: current.tenderId,
                tenderReference: current.tenderReference,
                contractReference: current.contractReference,
                deliveryReference: null,
                escrowReference: current.escrowReference,
                eventType: 'Escrow Funded',
                category: 'Escrow',
                actor: actorName,
                timestamp: now,
                outcome: `Funded (${summary.settlementAmountTada} tADA)`,
                description: `${current.escrowReference} funded under ${summary.network} (${demoRef}).`,
                verificationReference: demoRef,
                sourceType: 'Cardano Preprod / Demo Ledger',
              },
              ...prev.auditRecords,
            ]
          : prev.auditRecords,
      }
    })

    if (simulateOutcome === 'confirmed' && wallet.isDemoWallet) {
      walletService.adjustDemoBalanceTada(
        -(summary.settlementAmountTada + summary.estimatedFeeTada),
      )
    }

    if (!updatedEscrow || !createdTx) {
      throw new Error('Failed to record escrow funding state.')
    }

    return {
      escrow: updatedEscrow,
      transaction: createdTx,
    }
  }

  async prepareReleaseTransaction(
    escrowId: string,
    wallet: ConnectedWalletState,
  ): Promise<PreparedTransactionSummary> {
    await simulateDelay(150)
    const { escrows } = getProcurementStoreState()
    const escrow = escrows.find((e) => e.id === escrowId)
    if (!escrow) {
      throw new Error('Escrow record not found.')
    }

    const eligibility = canReleaseEscrow(escrow)
    if (!eligibility.allowed) {
      throw new Error(eligibility.reason)
    }

    const walletCheck = validateWalletForEscrowAction(
      wallet,
      0,
      escrow.estimatedNetworkFeeTada,
      escrow.network,
      { requireSufficientBalance: wallet.isDemoWallet },
    )
    if (!walletCheck.valid) {
      throw new Error(walletCheck.reason)
    }

    if (!wallet.isDemoWallet && wallet.mode === 'cip30') {
      throw new Error(
        'Live Cardano Preprod payment release requires deployed validator/backend integration.',
      )
    }

    return {
      escrowId: escrow.id,
      escrowReference: escrow.escrowReference,
      contractReference: escrow.contractReference,
      tenderTitle: escrow.tenderTitle,
      supplierName: escrow.supplierName,
      contractAmountLkr: escrow.contractAmountLkr,
      settlementAmountTada: escrow.settlementAmountTada,
      estimatedFeeTada: escrow.estimatedNetworkFeeTada,
      totalDebitedTada: escrow.estimatedNetworkFeeTada,
      network: wallet.network,
      walletProviderName: wallet.providerName ?? 'Demo Wallet (Simulated)',
      walletAddress: wallet.address ?? 'demo-wallet-local',
      isDemoTransaction: wallet.isDemoWallet,
    }
  }

  async submitReleaseTransaction(
    escrowId: string,
    wallet: ConnectedWalletState,
    actorName: string,
    simulateOutcome: FundingSimulationOutcome = 'confirmed',
  ): Promise<EscrowActionResponse> {
    const summary = await this.prepareReleaseTransaction(escrowId, wallet)
    await simulateDelay(360)

    const now = new Date().toISOString()
    let updatedEscrow: EscrowRecord | null = null
    let createdTx: EscrowTransactionRecord | null = null

    updateProcurementStoreState((prev) => {
      const current = prev.escrows.find((e) => e.id === escrowId)
      if (!current) {
        throw new Error('Escrow record not found.')
      }

      const eligibility = canReleaseEscrow(current)
      if (!eligibility.allowed) {
        throw new Error(eligibility.reason)
      }

      const demoRef = nextDemoTransactionRef(prev.transactions.length)
      const flowStatus = toTransactionFlowStatus(simulateOutcome)
      const isConfirmed = simulateOutcome === 'confirmed'
      const nextStatus = isConfirmed
        ? ('Released' as const)
        : simulateOutcome === 'rejected'
          ? current.status
          : ('Failed' as const)

      if (nextStatus !== current.status) {
        assertValidEscrowTransition(current.status, 'Release Pending')
        assertValidEscrowTransition('Release Pending', nextStatus)
      }

      const txError =
        simulateOutcome === 'rejected'
          ? 'Payment release authorization was rejected by the user.'
          : simulateOutcome === 'timeout'
            ? 'Release confirmation timed out.'
            : simulateOutcome === 'failed'
              ? 'Simulated release execution failed.'
              : null

      const nextTx: EscrowTransactionRecord = {
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        demoReference: demoRef,
        escrowId: current.id,
        escrowReference: current.escrowReference,
        contractReference: current.contractReference,
        tenderId: current.tenderId,
        tenderReference: current.tenderReference,
        tenderTitle: current.tenderTitle,
        supplierId: current.supplierId,
        supplierName: current.supplierName,
        category: 'Payment Release',
        status: flowStatus,
        network: summary.network,
        isDemoTransaction: summary.isDemoTransaction,
        amountTada: summary.settlementAmountTada,
        networkFeeTada: isConfirmed ? summary.estimatedFeeTada : 0,
        walletProvider: wallet.providerId,
        walletAddress: wallet.address,
        onChainTxHash: null,
        createdAt: now,
        submittedAt: simulateOutcome === 'rejected' ? null : now,
        confirmedAt: isConfirmed ? now : null,
        errorMessage: txError,
        summary: isConfirmed
          ? `Demo settlement (${summary.settlementAmountTada} tADA) released to ${current.supplierName}.`
          : `Payment release ${flowStatus.toLowerCase()} for ${current.escrowReference}.`,
      }

      const nextEscrow: EscrowRecord = {
        ...current,
        status: nextStatus,
        updatedAt: now,
        releasedAt: isConfirmed ? now : current.releasedAt,
        latestDemoRef: demoRef,
        lastError: txError,
        refundEligibility: isConfirmed
          ? {
              eligible: false,
              reason: 'Released payments cannot be refunded.',
              deadlineAt: null,
            }
          : current.refundEligibility,
      }

      const activity: ProcurementActivityItem = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tenderId: current.tenderId,
        tenderReference: current.tenderReference,
        type: 'escrow_updated',
        title: isConfirmed
          ? 'Escrow payment released (Demo Mode)'
          : `Payment release ${flowStatus.toLowerCase()}`,
        description: `${current.escrowReference} — ${summary.settlementAmountTada} tADA to ${current.supplierName}.`,
        timestamp: now,
        actorLabel: actorName,
      }

      updatedEscrow = nextEscrow
      createdTx = nextTx

      return {
        ...prev,
        escrows: prev.escrows.map((e) => (e.id === escrowId ? nextEscrow : e)),
        deliveries: prev.deliveries.map((d) =>
          d.tenderId === current.tenderId
            ? {
                ...d,
                paymentStatus: nextStatus,
                status:
                  isConfirmed && d.status === 'Accepted'
                    ? ('Completed' as const)
                    : d.status,
                updatedAt: now,
              }
            : d,
        ),
        tenders: isConfirmed
          ? prev.tenders.map((t) =>
              t.id === current.tenderId
                ? {
                    ...t,
                    status: 'Completed' as const,
                    updatedAt: now,
                    progress: {
                      ...t.progress,
                      paymentSecured: true,
                      deliveryCompleted: true,
                    },
                  }
                : t,
            )
          : prev.tenders,
        transactions: [nextTx, ...prev.transactions],
        activities: [activity, ...prev.activities],
        auditRecords: isConfirmed
          ? [
              {
                id: `aud-${Date.now()}-rel`,
                tenderId: current.tenderId,
                tenderReference: current.tenderReference,
                contractReference: current.contractReference,
                deliveryReference:
                  prev.deliveries.find((d) => d.tenderId === current.tenderId)
                    ?.deliveryReference ?? null,
                escrowReference: current.escrowReference,
                eventType: 'Payment Released',
                category: 'Escrow',
                actor: actorName,
                timestamp: now,
                outcome: `Released (${summary.settlementAmountTada} tADA)`,
                description: `Simulated settlement released for ${current.contractReference} (${demoRef}).`,
                verificationReference: demoRef,
                sourceType: 'Cardano Preprod / Demo Ledger',
              },
              ...prev.auditRecords,
            ]
          : prev.auditRecords,
      }
    })

    if (simulateOutcome === 'confirmed' && wallet.isDemoWallet) {
      walletService.adjustDemoBalanceTada(-summary.estimatedFeeTada)
    }

    if (!updatedEscrow || !createdTx) {
      throw new Error('Failed to record payment release.')
    }

    return {
      escrow: updatedEscrow,
      transaction: createdTx,
    }
  }

  async requestRefund(
    escrowId: string,
    reason: string,
    wallet: ConnectedWalletState,
    actorName: string,
  ): Promise<EscrowActionResponse> {
    await simulateDelay(300)
    const reasonError = validateTextReason(reason, 10)
    if (reasonError) {
      throw new Error(reasonError)
    }

    const walletCheck = validateWalletForEscrowAction(
      wallet,
      0,
      0.22,
      'Demo Mode',
      { requireSufficientBalance: false },
    )
    if (!walletCheck.valid) {
      throw new Error(walletCheck.reason)
    }

    const now = new Date().toISOString()
    let updatedEscrow: EscrowRecord | null = null
    let createdTx: EscrowTransactionRecord | null = null

    updateProcurementStoreState((prev) => {
      const current = prev.escrows.find((e) => e.id === escrowId)
      if (!current) {
        throw new Error('Escrow record not found.')
      }

      const eligibility = canRequestRefund(current)
      if (!eligibility.allowed) {
        throw new Error(eligibility.reason)
      }

      assertValidEscrowTransition(current.status, 'Refund Pending')
      assertValidEscrowTransition('Refund Pending', 'Refunded')

      const demoRef = nextDemoTransactionRef(prev.transactions.length)
      const nextTx: EscrowTransactionRecord = {
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        demoReference: demoRef,
        escrowId: current.id,
        escrowReference: current.escrowReference,
        contractReference: current.contractReference,
        tenderId: current.tenderId,
        tenderReference: current.tenderReference,
        tenderTitle: current.tenderTitle,
        supplierId: current.supplierId,
        supplierName: current.supplierName,
        category: 'Refund',
        status: 'Confirmed',
        network: wallet.network,
        isDemoTransaction: wallet.isDemoWallet,
        amountTada: current.settlementAmountTada,
        networkFeeTada: current.estimatedNetworkFeeTada,
        walletProvider: wallet.providerId,
        walletAddress: wallet.address,
        onChainTxHash: null,
        createdAt: now,
        submittedAt: now,
        confirmedAt: now,
        errorMessage: null,
        summary: `Demo escrow refund processed: ${reason.trim()}`,
      }

      const nextEscrow: EscrowRecord = {
        ...current,
        status: 'Refunded',
        updatedAt: now,
        refundedAt: now,
        latestDemoRef: demoRef,
        refundEligibility: {
          eligible: false,
          reason: 'This escrow has already been refunded.',
          deadlineAt: null,
        },
        dispute: {
          ...current.dispute,
          isDisputed: false,
        },
        notes: `Refund completed (${now.slice(0, 10)}): ${reason.trim()}`,
      }

      updatedEscrow = nextEscrow
      createdTx = nextTx

      return {
        ...prev,
        escrows: prev.escrows.map((e) => (e.id === escrowId ? nextEscrow : e)),
        transactions: [nextTx, ...prev.transactions],
        activities: [
          {
            id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            tenderId: current.tenderId,
            tenderReference: current.tenderReference,
            type: 'escrow_updated',
            title: 'Escrow refunded (Demo Mode)',
            description: `${current.escrowReference} refunded to buyer (${current.settlementAmountTada} tADA). Reason: ${reason.trim()}`,
            timestamp: now,
            actorLabel: actorName,
          },
          ...prev.activities,
        ],
      }
    })

    if (wallet.isDemoWallet && updatedEscrow) {
      const refundedEscrow = updatedEscrow as EscrowRecord
      walletService.adjustDemoBalanceTada(refundedEscrow.settlementAmountTada)
    }

    if (!updatedEscrow || !createdTx) {
      throw new Error('Failed to record escrow refund.')
    }

    return {
      escrow: updatedEscrow,
      transaction: createdTx,
    }
  }

  async reportDispute(
    escrowId: string,
    reason: string,
    openedByRole: 'buyer' | 'supplier',
    actorName: string,
  ): Promise<EscrowRecord> {
    await simulateDelay(220)
    const reasonError = validateTextReason(reason, 10)
    if (reasonError) {
      throw new Error(reasonError)
    }

    const now = new Date().toISOString()
    let updatedEscrow: EscrowRecord | null = null

    updateProcurementStoreState((prev) => {
      const current = prev.escrows.find((e) => e.id === escrowId)
      if (!current) {
        throw new Error('Escrow record not found.')
      }

      const eligibility = canOpenDispute(current)
      if (!eligibility.allowed) {
        throw new Error(eligibility.reason)
      }

      assertValidEscrowTransition(current.status, 'Disputed')

      const nextEscrow: EscrowRecord = {
        ...current,
        status: 'Disputed',
        updatedAt: now,
        dispute: {
          isDisputed: true,
          reason: reason.trim(),
          openedByRole,
          openedAt: now,
          resolutionNote:
            'Automatic payout release is frozen while this dispute is under review.',
        },
        refundEligibility: current.fundedAt
          ? {
              eligible: true,
              reason: 'Refund may be requested if dispute cannot be resolved.',
              deadlineAt: current.refundEligibility.deadlineAt,
            }
          : current.refundEligibility,
      }

      updatedEscrow = nextEscrow

      return {
        ...prev,
        escrows: prev.escrows.map((e) => (e.id === escrowId ? nextEscrow : e)),
        activities: [
          {
            id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            tenderId: current.tenderId,
            tenderReference: current.tenderReference,
            type: 'escrow_updated',
            title: 'Escrow dispute opened',
            description: `${current.escrowReference} placed under dispute freeze: ${reason.trim()}`,
            timestamp: now,
            actorLabel: actorName,
          },
          ...prev.activities,
        ],
      }
    })

    if (!updatedEscrow) {
      throw new Error('Failed to open dispute.')
    }

    return updatedEscrow
  }

  async setSyntheticDeliveryFixtureForPhase8Test(
    escrowId: string,
    note: string,
    actorName: string,
  ): Promise<EscrowRecord> {
    await simulateDelay(180)
    const now = new Date().toISOString()
    let updatedEscrow: EscrowRecord | null = null

    updateProcurementStoreState((prev) => {
      const current = prev.escrows.find((e) => e.id === escrowId)
      if (!current) {
        throw new Error('Escrow record not found.')
      }
      if (!current.fundedAt) {
        throw new Error('Escrow must be funded before applying the Phase 8 delivery test fixture.')
      }
      if (current.dispute.isDisputed || current.status === 'Disputed') {
        throw new Error('Cannot mark delivery confirmed while escrow is under dispute.')
      }
      if (current.status === 'Released' || current.status === 'Refunded') {
        throw new Error(`Escrow is already ${current.status.toLowerCase()}.`)
      }

      assertValidEscrowTransition(current.status, 'Delivery Confirmed')

      const nextEscrow: EscrowRecord = {
        ...current,
        status: 'Delivery Confirmed',
        updatedAt: now,
        deliveryStatus: 'Confirmed',
        deliveryConfirmedAt: now,
        deliveryConfirmationSource: 'Phase 8 Synthetic Fixture',
        deliveryConfirmationNote:
          note.trim() ||
          'Explicit Phase 8 synthetic delivery confirmation fixture applied for escrow release testing (Phase 9 delivery workflow remains separate).',
      }

      updatedEscrow = nextEscrow

      return {
        ...prev,
        escrows: prev.escrows.map((e) => (e.id === escrowId ? nextEscrow : e)),
        activities: [
          {
            id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            tenderId: current.tenderId,
            tenderReference: current.tenderReference,
            type: 'escrow_updated',
            title: 'Phase 8 synthetic delivery fixture confirmed',
            description: `${current.escrowReference} marked Delivery Confirmed for Phase 8 release testing.`,
            timestamp: now,
            actorLabel: actorName,
          },
          ...prev.activities,
        ],
      }
    })

    if (!updatedEscrow) {
      throw new Error('Failed to apply Phase 8 delivery fixture.')
    }

    return updatedEscrow
  }

  async getTransactionStatus(txId: string): Promise<EscrowTransactionRecord | null> {
    await simulateDelay(100)
    const { transactions } = getProcurementStoreState()
    return transactions.find((tx) => tx.id === txId) ?? null
  }

  async getTransactionHistory(
    escrowId?: string,
  ): Promise<EscrowTransactionRecord[]> {
    await simulateDelay(120)
    const { transactions } = getProcurementStoreState()
    const filtered = escrowId
      ? transactions.filter((tx) => tx.escrowId === escrowId)
      : transactions
    return [...filtered].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
  }
}

export const mockEscrowService = new MockEscrowAdapter()
