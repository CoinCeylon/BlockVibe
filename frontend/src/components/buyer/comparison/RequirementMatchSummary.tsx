import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from 'lucide-react'
import type { RequirementMatchStatus } from '../../../types/analysis'
import type { ComparisonRow } from '../../../types/comparison'
import { Badge, Card, CardDescription, CardHeader, CardTitle } from '../../ui'
import type { BadgeVariant } from '../../ui'

export interface RequirementMatchSummaryProps {
  rows: ComparisonRow[]
}

const BADGE_MAP: Record<
  RequirementMatchStatus,
  { variant: BadgeVariant; shortLabel: string; icon: typeof CheckCircle2 }
> = {
  'Meets Requirement': {
    variant: 'emerald',
    shortLabel: 'Meets',
    icon: CheckCircle2,
  },
  'Does Not Meet Requirement': {
    variant: 'red',
    shortLabel: 'Fails',
    icon: XCircle,
  },
  'Missing Information': {
    variant: 'amber',
    shortLabel: 'Missing',
    icon: HelpCircle,
  },
  'Manual Review Required': {
    variant: 'amber',
    shortLabel: 'Manual Review',
    icon: AlertTriangle,
  },
}

export function RequirementMatchSummary({
  rows,
}: RequirementMatchSummaryProps) {
  const requirementNames =
    rows[0]?.requirementMatches.map((m) => ({
      id: m.id,
      name: m.requirementName,
      required: m.requiredValue,
    })) ?? []

  if (rows.length === 0) {
    return null
  }

  return (
    <Card variant="default" padding="none" className="overflow-hidden">
      <div className="border-b border-[#E2E8F0] px-5 py-4">
        <CardHeader className="mb-0">
          <CardTitle>Technical &amp; Numerical Requirement Match Summary</CardTitle>
          <CardDescription>
            Side-by-side requirement verification status across shortlisted
            quotations
          </CardDescription>
        </CardHeader>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-[#64748B] uppercase">
            <tr>
              <th className="px-5 py-3">Requirement</th>
              {rows.map((row) => (
                <th key={row.quotationId} className="px-4 py-3">
                  <div>{row.supplierName}</div>
                  <div className="font-mono text-[10px] font-normal text-slate-400">
                    {row.quotationReference}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {requirementNames.map((req) => (
              <tr key={req.id} className="hover:bg-[#F8FAFC]">
                <td className="px-5 py-3.5">
                  <p className="font-semibold text-[#0F172A]">{req.name}</p>
                  <p className="text-[11px] text-[#64748B]">{req.required}</p>
                </td>
                {rows.map((row) => {
                  const match = row.requirementMatches.find(
                    (m) => m.id === req.id,
                  )
                  if (!match) {
                    return (
                      <td key={row.quotationId} className="px-4 py-3.5">
                        —
                      </td>
                    )
                  }
                  const cfg = BADGE_MAP[match.status]
                  const Icon = cfg.icon
                  return (
                    <td key={row.quotationId} className="px-4 py-3.5">
                      <Badge
                        variant={cfg.variant}
                        size="sm"
                        icon={<Icon className="h-3 w-3" aria-hidden="true" />}
                      >
                        {cfg.shortLabel}
                      </Badge>
                      <p className="mt-1 text-[11px] text-[#64748B]">
                        {match.offeredValue}
                      </p>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
