import type { ProcurementAuditReportData } from '../types/report'
import { getProcurementAuditDetails } from './auditService'

export async function getAuditReport(
  tenderId: string,
  generatedBy: string,
): Promise<ProcurementAuditReportData | null> {
  const detail = await getProcurementAuditDetails(tenderId)
  if (!detail) return null

  const flaggedIssues: string[] = []
  if (detail.summary.flagSummary) {
    flaggedIssues.push(detail.summary.flagSummary)
  }
  if (detail.integrityStatusLabel.includes('mismatch')) {
    flaggedIssues.push(detail.integrityStatusLabel)
  }

  return {
    reportReference: `RPT-${detail.summary.tenderReference}-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}`,
    generatedAt: new Date().toISOString(),
    generatedBy,
    detail,
    flaggedIssues,
    limitationsStatement:
      'Generated in FairTender Frontend Demo Mode. Application records, local hash comparisons, simulated Midnight ZK eligibility results, and Demo Mode escrow/settlement entries are synthetic demonstration artifacts and must not be represented as live immutable blockchain or audited regulatory attestations until integrated with deployed Midnight and Cardano Preprod validators.',
  }
}
