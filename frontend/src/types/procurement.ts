export const PROCUREMENT_CATEGORIES = [
  'IT Equipment',
  'Electronics',
  'Office Supplies',
  'Construction',
  'Medical Equipment',
  'Industrial Equipment',
  'Professional Services',
  'Other',
] as const

export type ProcurementCategory = (typeof PROCUREMENT_CATEGORIES)[number]

export const TENDER_STATUSES = [
  'Draft',
  'Open',
  'Closed',
  'Under Evaluation',
  'Awarded',
  'Completed',
  'Cancelled',
] as const

export type TenderStatus = (typeof TENDER_STATUSES)[number]

export type EvaluationMethod = 'Lowest Qualified Price'

export type ProcurementActivityType =
  | 'tender_created'
  | 'tender_published'
  | 'quotation_received'
  | 'deadline_reached'
  | 'evaluation_started'
  | 'tender_awarded'
  | 'tender_cancelled'
  | 'delivery_completed'
  | 'escrow_updated'

export interface ProcurementActivityItem {
  id: string
  tenderId: string
  tenderReference: string
  type: ProcurementActivityType
  title: string
  description: string
  timestamp: string
  actorLabel: string
}
