import type { LucideIcon } from 'lucide-react'
import type { StatusKind } from './common'

export interface PlatformFeature {
  id: string
  title: string
  description: string
  badge: string
  icon: LucideIcon
}

export interface WorkflowStep {
  stepNumber: string
  title: string
  description: string
  icon: LucideIcon
}

export interface TechnologyPillar {
  id: 'midnight' | 'cardano'
  name: string
  role: string
  summary: string
  accentLabel: string
  icon: LucideIcon
  capabilities: string[]
}

export interface TargetAudienceItem {
  id: string
  group: string
  summary: string
  benefit: string
  icon: LucideIcon
}

export interface PreviewQuotationRow {
  supplierAlias: string
  submittedAt: string
  aiCompleteness: string
  eligibilityStatus: StatusKind
  escrowReadiness: string
}

export interface HeroPreviewTender {
  referenceId: string
  title: string
  organization: string
  status: StatusKind
  sealedSubmissions: number
  budgetCeilingLkr: number
  midnightProofStatus: StatusKind
  cardanoEscrowStatus: StatusKind
  aiCheckSummary: string
  quotations: PreviewQuotationRow[]
}
