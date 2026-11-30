import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Scale,
  XCircle,
} from 'lucide-react'
import type {
  RequirementMatchResult,
  RequirementMatchStatus,
} from '../../../types/analysis'
import { Badge, Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'
import type { BadgeVariant } from '../../ui'

export interface SpecificationMatchTableProps {
  matches: RequirementMatchResult[]
}

const MATCH_BADGE_MAP: Record<
  RequirementMatchStatus,
  { variant: BadgeVariant; icon: typeof CheckCircle2 }
> = {
  'Meets Requirement': { variant: 'emerald', icon: CheckCircle2 },
  'Does Not Meet Requirement': { variant: 'red', icon: XCircle },
  'Missing Information': { variant: 'amber', icon: HelpCircle },
  'Manual Review Required': { variant: 'amber', icon: AlertTriangle },
}

export function SpecificationMatchTable({
  matches,
}: SpecificationMatchTableProps) {
  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Specification &amp; Rule Matching</CardTitle>
        <CardDescription>
          Deterministic TypeScript rule comparison against buyer tender
          requirements. Complex technical criteria require manual review.
        </CardDescription>
      </CardHeader>

      {matches.length === 0 ? (
        <EmptyState
          icon={Scale}
          title="No requirement comparison generated"
          description="Run simulated analysis to compare offered values against tender rules."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold tracking-wide text-[#64748B] uppercase">
                <th className="px-4 py-3">Requirement</th>
                <th className="px-4 py-3">Required Value</th>
                <th className="px-4 py-3">Offered Value</th>
                <th className="px-4 py-3">Match Status</th>
                <th className="px-4 py-3">Evidence</th>
                <th className="px-4 py-3">Review Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {matches.map((match) => {
                const badgeCfg = MATCH_BADGE_MAP[match.status]
                const Icon = badgeCfg.icon
                return (
                  <tr key={match.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3.5 font-semibold text-[#0F172A]">
                      {match.requirementName}
                    </td>
                    <td className="px-4 py-3.5 text-[#64748B]">
                      {match.requiredValue}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#0F172A]">
                      {match.offeredValue}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <Badge
                        variant={badgeCfg.variant}
                        size="sm"
                        icon={<Icon className="h-3 w-3" aria-hidden="true" />}
                      >
                        {match.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-[#64748B]">
                      {match.evidenceAvailable
                        ? match.evidenceReference ?? 'Value extracted'
                        : 'Missing evidence'}
                    </td>
                    <td className="px-4 py-3.5 text-[#64748B]">
                      {match.reviewNotes}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
