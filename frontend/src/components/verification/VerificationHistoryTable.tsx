import { History } from 'lucide-react'
import type { VerificationRequestHistoryItem } from '../../types/verification'
import { formatDateTime } from '../../utils/tenderFormatters'
import { Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../ui'
import { VerificationStatusBadge } from './VerificationStatusBadge'

export interface VerificationHistoryTableProps {
  history: VerificationRequestHistoryItem[]
}

export function VerificationHistoryTable({
  history,
}: VerificationHistoryTableProps) {
  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Verification Request History</CardTitle>
        <CardDescription>
          Application-level demonstration request log (no sensitive attributes
          stored)
        </CardDescription>
      </CardHeader>

      {history.length === 0 ? (
        <EmptyState
          icon={History}
          title="No verification requests yet"
          description="Request verification on any requirement card above to see simulated outcomes recorded here."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-[#64748B] uppercase">
                <th className="px-4 py-3">Request Ref</th>
                <th className="px-4 py-3">Tender</th>
                <th className="px-4 py-3">Requirement</th>
                <th className="px-4 py-3">Outcome</th>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {history.map((item) => (
                <tr key={item.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-4 py-3 font-mono font-semibold text-[#0F172A]">
                    {item.requestReference}
                  </td>
                  <td className="px-4 py-3 font-mono text-[#059669]">
                    {item.tenderReference}
                  </td>
                  <td className="px-4 py-3 font-medium text-[#0F172A]">
                    {item.requirementName}
                  </td>
                  <td className="px-4 py-3">
                    <VerificationStatusBadge status={item.outcomeStatus} />
                  </td>
                  <td className="px-4 py-3 text-[#64748B]">
                    {formatDateTime(item.requestedAt)}
                  </td>
                  <td className="px-4 py-3 text-[#64748B]">{item.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
