import { ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { VerificationRequirementRecord } from '../../../types/verification'
import { formatDateTime } from '../../../utils/tenderFormatters'
import { Badge } from '../../ui/Badge'
import { Card } from '../../ui/Card'
import { EmptyState } from '../../ui/EmptyState'
import { Select } from '../../ui/Select'

interface VerificationAuditTableProps {
  records: VerificationRequirementRecord[]
}

export function VerificationAuditTable({
  records,
}: VerificationAuditTableProps) {
  const [tenderFilter, setTenderFilter] = useState('All')
  const [categoryFilter, setCategoryFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')

  const tenderOptions = Array.from(
    new Set(records.map((r) => r.tenderReference)),
  )
  const categoryOptions = Array.from(
    new Set(records.map((r) => r.requirementName)),
  )

  const filtered = useMemo(
    () =>
      records.filter((rec) => {
        if (tenderFilter !== 'All' && rec.tenderReference !== tenderFilter)
          return false
        if (categoryFilter !== 'All' && rec.requirementName !== categoryFilter)
          return false
        if (statusFilter !== 'All' && rec.status !== statusFilter) return false
        return true
      }),
    [records, tenderFilter, categoryFilter, statusFilter],
  )

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="grid grid-cols-1 gap-3 pb-4 sm:grid-cols-3">
        <Select
          value={tenderFilter}
          onChange={(e) => setTenderFilter(e.target.value)}
          options={[
            { label: 'All Tenders', value: 'All' },
            ...tenderOptions.map((t) => ({ label: t, value: t })),
          ]}
        />
        <Select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          options={[
            { label: 'All Requirement Categories', value: 'All' },
            ...categoryOptions.map((c) => ({ label: c, value: c })),
          ]}
        />
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { label: 'All Verification Statuses', value: 'All' },
            { label: 'Verified', value: 'Verified' },
            { label: 'Pending', value: 'Pending' },
            { label: 'Failed', value: 'Failed' },
            { label: 'Not Requested', value: 'Not Requested' },
            { label: 'Expired', value: 'Expired' },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No verification audit records match filters"
          description="Verification outcomes appear without exposing underlying private financial or registration attributes."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                <th className="py-2.5 pr-3 font-semibold">Submission / Tender</th>
                <th className="py-2.5 pr-3 font-semibold">
                  Requirement Category
                </th>
                <th className="py-2.5 pr-3 font-semibold">Verification Status</th>
                <th className="py-2.5 pr-3 font-semibold">Verification Source</th>
                <th className="py-2.5 pr-3 font-semibold">Proof / Tx Ref</th>
                <th className="py-2.5 font-semibold">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filtered.map((rec) => (
                <tr key={rec.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-2.5 pr-3">
                    <p className="font-mono font-semibold text-[#0F172A]">
                      {rec.submissionReference}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {rec.tenderReference}
                    </p>
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-[#0F172A]">
                    {rec.requirementName}
                  </td>
                  <td className="py-2.5 pr-3">
                    <Badge
                      variant={
                        rec.status === 'Verified'
                          ? 'emerald'
                          : rec.status === 'Failed' || rec.status === 'Expired'
                            ? 'red'
                            : 'amber'
                      }
                    >
                      {rec.status}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-3 text-[#64748B]">
                    {rec.proofSourceLabel}
                    {rec.isSimulatedDemo ? ' (Simulated Demo)' : ''}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-[#64748B]">
                    {rec.midnightProofReference ??
                      rec.midnightTransactionReference ??
                      'Pending real Midnight proof integration'}
                  </td>
                  <td className="py-2.5 text-[#64748B]">
                    {formatDateTime(rec.updatedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
