import {
  ClipboardCheck,
  FileCheck2,
  FileSearch,
  PackageCheck,
  Scale,
  Settings,
  ShieldCheck,
  Truck,
  Vault,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ROUTES } from '../constants/routes'
import type { UserRole } from '../types/common'

export interface WorkspaceModuleMetadata {
  path: string
  role: UserRole
  title: string
  description: string
  icon: LucideIcon
  plannedCapabilities: string[]
}

export const WORKSPACE_MODULE_PAGES: WorkspaceModuleMetadata[] = [
  // Buyer future-phase sub-routes (Tenders & Quotations are implemented in Phase 4)
  {
    path: ROUTES.BUYER_VERIFICATION,
    role: 'buyer',
    title: 'Supplier Verification',
    description: 'Verify supplier eligibility via Midnight zero-knowledge proofs.',
    icon: ShieldCheck,
    plannedCapabilities: [
      'Confirm tax, license and certification criteria privately',
      'View verified/pending ZK proof statuses per bidder',
      'Protect raw supplier financial statements from exposure',
      'Export verification attestations to audit records',
    ],
  },
  {
    path: ROUTES.BUYER_EVALUATION,
    role: 'buyer',
    title: 'Tender Evaluation',
    description: 'Apply deterministic rule-based scoring to select a qualified supplier.',
    icon: Scale,
    plannedCapabilities: [
      'Weighted technical, compliance and pricing rule engine',
      'Automatic filtering of non-verified bids',
      'Defensible award rationale generation',
      'One-click transition to Cardano escrow funding',
    ],
  },
  {
    path: ROUTES.BUYER_ESCROW,
    role: 'buyer',
    title: 'Payment Escrow',
    description: 'Fund and manage Cardano smart contract payment escrow for awarded tenders.',
    icon: Vault,
    plannedCapabilities: [
      'Lock approved procurement funds in Cardano escrow',
      'Track milestone-based payment release conditions',
      'Approve verified deliveries to release vendor payouts',
      'View immutable escrow transaction references',
    ],
  },
  {
    path: ROUTES.BUYER_DELIVERIES,
    role: 'buyer',
    title: 'Deliveries',
    description: 'Confirm supplier milestone deliveries prior to escrow release.',
    icon: Truck,
    plannedCapabilities: [
      'Inspect supplier delivery proofs and packing records',
      'Record buyer acceptance or discrepancy notes',
      'Trigger Cardano escrow settlement upon confirmation',
      'Archive delivery confirmations for audit inspection',
    ],
  },
  {
    path: ROUTES.BUYER_AUDIT_RECORDS,
    role: 'buyer',
    title: 'Audit Records',
    description: 'Access tamper-evident tender, verification and payment settlement logs.',
    icon: ClipboardCheck,
    plannedCapabilities: [
      'Complete chronological timeline for every tender',
      'Cryptographic verification references for ZK checks',
      'Award decision rule snapshots and approval logs',
      'Read-only auditor sharing controls',
    ],
  },
  {
    path: ROUTES.BUYER_SETTINGS,
    role: 'buyer',
    title: 'Settings',
    description: 'Configure buyer organization profile, preferences and demo workspace settings.',
    icon: Settings,
    plannedCapabilities: [
      'Organization profile and representative details',
      'Default tender evaluation templates',
      'Cardano wallet connection settings (future phase)',
      'Notification and security preferences',
    ],
  },

  // Supplier future-phase sub-routes (Browse Tenders, My Quotations & Profile are implemented in Phase 5)
  {
    path: ROUTES.SUPPLIER_VERIFICATION,
    role: 'supplier',
    title: 'Verification',
    description: 'Generate Midnight zero-knowledge proofs of supplier eligibility.',
    icon: ShieldCheck,
    plannedCapabilities: [
      'Verify business registration and tax standing privately',
      'Generate reusable ZK eligibility proofs without leaking data',
      'Track verification status across active tenders',
      'Inspect proof validity and expiration',
    ],
  },
  {
    path: ROUTES.SUPPLIER_CONTRACTS,
    role: 'supplier',
    title: 'Awarded Contracts',
    description: 'View awarded tenders, milestone schedules and escrowed contract values.',
    icon: PackageCheck,
    plannedCapabilities: [
      'Inspect awarded contract terms and deliverables',
      'Verify Cardano escrow funding before starting fulfillment',
      'Track milestone acceptance progress',
      'Download contract award summaries',
    ],
  },
  {
    path: ROUTES.SUPPLIER_DELIVERIES,
    role: 'supplier',
    title: 'Deliveries',
    description: 'Upload milestone delivery documentation for buyer confirmation.',
    icon: Truck,
    plannedCapabilities: [
      'Submit shipment tracking and handover certificates',
      'Notify buyer for milestone inspection',
      'Track buyer acceptance status in real time',
      'Resolve delivery review questions',
    ],
  },
  {
    path: ROUTES.SUPPLIER_PAYMENTS,
    role: 'supplier',
    title: 'Payments',
    description: 'Track Cardano smart contract escrow locks and released supplier payouts.',
    icon: Wallet,
    plannedCapabilities: [
      'View escrowed contract balances awaiting delivery',
      'Verify payout release transactions on Cardano',
      'Download settlement receipts for accounting',
      'Monitor historical payment timelines',
    ],
  },
  {
    path: ROUTES.SUPPLIER_SETTINGS,
    role: 'supplier',
    title: 'Settings',
    description: 'Manage supplier business profile, credentials and wallet settings.',
    icon: Settings,
    plannedCapabilities: [
      'Update business registration and contact info',
      'Manage compliance credentials for ZK proofs',
      'Configure Cardano payout wallet address (future phase)',
      'Notification preferences',
    ],
  },

  // Auditor sub-routes
  {
    path: ROUTES.AUDITOR_PROCUREMENT_RECORDS,
    role: 'auditor',
    title: 'Procurement Records',
    description: 'Inspect published tender rules, sealed bid counts and evaluation records.',
    icon: FileSearch,
    plannedCapabilities: [
      'Read-only inspection of tender timelines and rules',
      'Verify bid submissions occurred prior to close',
      'Review rule-based scoring and award consistency',
      'Flag procedural anomalies for institutional review',
    ],
  },
  {
    path: ROUTES.AUDITOR_VERIFICATION_RECORDS,
    role: 'auditor',
    title: 'Verification Records',
    description: 'Audit Midnight zero-knowledge supplier eligibility attestations.',
    icon: ShieldCheck,
    plannedCapabilities: [
      'Inspect proof verification timestamps and rule coverage',
      'Confirm eligibility without accessing raw vendor secrets',
      'Cross-check awarded suppliers against verified proofs',
      'Export verification attestation logs',
    ],
  },
  {
    path: ROUTES.AUDITOR_ESCROW_TRANSACTIONS,
    role: 'auditor',
    title: 'Escrow Transactions',
    description: 'Verify Cardano escrow funding, milestone locks and payout releases.',
    icon: Vault,
    plannedCapabilities: [
      'Trace escrow creation and funding transactions',
      'Match delivery confirmations to payment releases',
      'Verify settlement amounts against awarded contracts',
      'Inspect transaction hashes and timestamps',
    ],
  },
  {
    path: ROUTES.AUDITOR_REPORTS,
    role: 'auditor',
    title: 'Audit Reports',
    description: 'Generate verifiable procurement assurance summaries for stakeholders.',
    icon: FileCheck2,
    plannedCapabilities: [
      'Compile end-to-end tender compliance reports',
      'Include ZK proof and escrow settlement references',
      'Export structured audit packages (CSV / PDF)',
      'Maintain institutional review history',
    ],
  },
  {
    path: ROUTES.AUDITOR_SETTINGS,
    role: 'auditor',
    title: 'Settings',
    description: 'Manage demo auditor profile and institutional oversight preferences.',
    icon: Settings,
    plannedCapabilities: [
      'Audit practice profile and license details',
      'Read-only oversight scope preferences',
      'Report export formatting defaults',
      'Session and notification settings',
    ],
  },
]
