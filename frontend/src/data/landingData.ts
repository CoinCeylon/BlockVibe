import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Cpu,
  FileCheck2,
  FileLock2,
  FilePlus2,
  FileSearch,
  GraduationCap,
  Landmark,
  Lock,
  Scale,
  ShieldCheck,
  Store,
  UserCheck,
  Vault,
} from 'lucide-react'
import type {
  HeroPreviewTender,
  PlatformFeature,
  TargetAudienceItem,
  TechnologyPillar,
  WorkflowStep,
} from '../types/landing'

/**
 * Illustrative sample tender used exclusively for the landing page UI preview.
 * Does not represent live blockchain state or real customer data.
 */
export const ILLUSTRATIVE_HERO_TENDER: HeroPreviewTender = {
  referenceId: 'FT-2026-001',
  title: 'Computer Laboratory Equipment Procurement',
  organization: 'Demo University · Illustrative Preview',
  status: 'evaluating',
  sealedSubmissions: 5,
  budgetCeilingLkr: 2500000,
  midnightProofStatus: 'zk-verified',
  cardanoEscrowStatus: 'escrow-locked',
  aiCheckSummary: '5 encrypted commitments sealed (AI spec extraction opens post-deadline)',
  quotations: [
    {
      supplierAlias: 'Sealed Supplier #01',
      submittedAt: 'Sealed Pre-deadline',
      aiCompleteness: 'Commitment Hash Locked',
      eligibilityStatus: 'zk-verified',
      escrowReadiness: 'Escrow Ready',
    },
    {
      supplierAlias: 'Sealed Supplier #02',
      submittedAt: 'Sealed Pre-deadline',
      aiCompleteness: 'Commitment Hash Locked',
      eligibilityStatus: 'zk-verified',
      escrowReadiness: 'Escrow Ready',
    },
    {
      supplierAlias: 'Sealed Supplier #03',
      submittedAt: 'Sealed Pre-deadline',
      aiCompleteness: 'Awaiting Proof Verification',
      eligibilityStatus: 'pending-proof',
      escrowReadiness: 'Awaiting Proof',
    },
  ],
}

export const PLATFORM_FEATURES: PlatformFeature[] = [
  {
    id: 'confidential-quotations',
    title: 'Confidential Quotations',
    description:
      'Protect sensitive supplier pricing and technical proposals from premature disclosure or unauthorized viewing before tender close.',
    badge: 'Privacy',
    icon: FileLock2,
  },
  {
    id: 'ai-document-analysis',
    title: 'AI-Powered Document Analysis',
    description:
      'Automatically extract line items, compliance clauses and missing requirements from uploaded quotation PDFs to support objective review.',
    badge: 'AI Assist',
    icon: FileSearch,
  },
  {
    id: 'private-supplier-verification',
    title: 'Private Supplier Verification',
    description:
      'Verify tax standing, certifications and eligibility rules through Midnight zero-knowledge proofs without exposing private business records.',
    badge: 'Midnight ZK',
    icon: ShieldCheck,
  },
  {
    id: 'verifiable-tender-evaluation',
    title: 'Verifiable Tender Evaluation',
    description:
      'Apply transparent, rule-based scoring criteria to shortlisted suppliers so award decisions remain consistent and defensible.',
    badge: 'Governance',
    icon: Scale,
  },
  {
    id: 'smart-contract-escrow',
    title: 'Smart Contract Payment Escrow',
    description:
      'Lock approved procurement funds in Cardano smart contract escrow and release payment only when delivery milestones are confirmed.',
    badge: 'Cardano',
    icon: Vault,
  },
  {
    id: 'transparent-audit-trail',
    title: 'Transparent Audit Trail',
    description:
      'Maintain tamper-evident records of tender rules, eligibility attestations and settlement events for independent auditor inspection.',
    badge: 'Auditability',
    icon: ClipboardCheck,
  },
]

export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    stepNumber: '01',
    title: 'Create a Tender',
    description:
      'Buyers publish structured requirements, eligibility criteria, deadlines and escrow terms.',
    icon: FilePlus2,
  },
  {
    stepNumber: '02',
    title: 'Submit Private Quotations',
    description:
      'Suppliers submit confidential quotation documents without exposing bids to competing vendors.',
    icon: Lock,
  },
  {
    stepNumber: '03',
    title: 'Analyze Documents',
    description:
      'AI document processing parses quotation details and flags missing specifications or inconsistencies.',
    icon: Cpu,
  },
  {
    stepNumber: '04',
    title: 'Verify Supplier Eligibility',
    description:
      'Midnight zero-knowledge proofs confirm compliance criteria while keeping underlying supplier data private.',
    icon: ShieldCheck,
  },
  {
    stepNumber: '05',
    title: 'Select a Qualified Supplier',
    description:
      'Rule-based evaluation ranks eligible bids objectively and records the award decision.',
    icon: CheckCircle2,
  },
  {
    stepNumber: '06',
    title: 'Secure and Release Payment',
    description:
      'Funds are locked in Cardano escrow and released automatically once delivery is verified.',
    icon: Landmark,
  },
]

export const TECHNOLOGY_PILLARS: TechnologyPillar[] = [
  {
    id: 'midnight',
    name: 'Midnight',
    role: 'Confidential Eligibility & Selective Disclosure',
    summary:
      'Designed to verify supplier compliance and quotation constraints without forcing organizations or vendors to expose sensitive commercial records publicly.',
    accentLabel: 'Privacy Layer (Planned Integration)',
    icon: ShieldCheck,
    capabilities: [
      'Programmable privacy for procurement rules and sensitive commercial disclosures',
      'Zero-knowledge proofs confirming threshold and compliance criteria without data leakage',
      'Confidential supplier verification preserving competitive pricing and credentials',
    ],
  },
  {
    id: 'cardano',
    name: 'Cardano',
    role: 'Escrow Settlement & Verifiable Records',
    summary:
      'Provides deterministic smart contract execution for locking tender funds, enforcing milestone release conditions and anchoring verifiable audit commitments.',
    accentLabel: 'Settlement Layer (Planned Integration)',
    icon: Landmark,
    capabilities: [
      'Smart contracts enforcing buyer funding and supplier delivery release conditions',
      'Payment escrow reducing counterparty risk for both buyers and qualified vendors',
      'Verifiable transaction records enabling independent post-award audit checks',
    ],
  },
]

export const TARGET_USERS: TargetAudienceItem[] = [
  {
    id: 'purchasing-organizations',
    group: 'Purchasing Organizations',
    summary:
      'Standardize tender intake, prevent bid leaks and enforce milestone-backed payment controls.',
    benefit: 'Structured governance from RFQ to settlement',
    icon: Building2,
  },
  {
    id: 'suppliers',
    group: 'Suppliers',
    summary:
      'Submit confidential pricing with confidence that funds are escrowed before fulfillment begins.',
    benefit: 'Protected bids & predictable payment release',
    icon: UserCheck,
  },
  {
    id: 'universities-institutions',
    group: 'Universities & Institutions',
    summary:
      'Meet strict grant, public-sector and institutional accountability standards without manual paperwork.',
    benefit: 'Defensible, audit-ready procurement records',
    icon: GraduationCap,
  },
  {
    id: 'smes',
    group: 'SMEs',
    summary:
      'Prove compliance and compete fairly on merit without exposing proprietary cost structures.',
    benefit: 'Lower barrier to verified institutional tenders',
    icon: Store,
  },
  {
    id: 'independent-auditors',
    group: 'Independent Auditors',
    summary:
      'Inspect rule adherence, eligibility proof statuses and escrow settlements in one traceable view.',
    benefit: 'Verifiable trail across every tender stage',
    icon: FileCheck2,
  },
]
