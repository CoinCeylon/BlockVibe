import type { ProcurementAuditDetailData } from './audit'

export interface ProcurementAuditReportData {
  reportReference: string
  generatedAt: string
  generatedBy: string
  detail: ProcurementAuditDetailData
  flaggedIssues: string[]
  limitationsStatement: string
}
