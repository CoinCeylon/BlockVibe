import { ArrowRight, Eye, FolderKanban } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  getBuyerTenderDetailsRoute,
  ROUTES,
} from '../../../constants/routes'
import type { Tender } from '../../../types/tender'
import { formatDateShort, formatLkr } from '../../../utils/tenderFormatters'
import { Button, Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'
import { TenderStatusBadge } from '../tenders/TenderStatusBadge'

export interface RecentTendersTableProps {
  tenders: Tender[]
}

export function RecentTendersTable({ tenders }: RecentTendersTableProps) {
  const recent = tenders.slice(0, 5)

  return (
    <Card variant="default" padding="md">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <CardHeader className="mb-0">
          <CardTitle>Recent Tenders</CardTitle>
          <CardDescription>
            Latest tender records and quotation counts
          </CardDescription>
        </CardHeader>
        <Link to={ROUTES.BUYER_TENDERS}>
          <Button
            variant="outline"
            size="sm"
            rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Manage All
          </Button>
        </Link>
      </div>

      {recent.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No tenders created yet"
          description="Create your first tender to start managing quotations."
          action={
            <Link to={ROUTES.BUYER_CREATE_TENDER}>
              <Button variant="primary" size="sm">
                Create Tender
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-xs font-semibold tracking-wide text-[#64748B] uppercase">
                <th className="py-3 pr-4">Tender ID</th>
                <th className="py-3 pr-4">Title</th>
                <th className="py-3 pr-4">Category</th>
                <th className="py-3 pr-4">Max Budget</th>
                <th className="py-3 pr-4">Deadline</th>
                <th className="py-3 pr-4">Quotations</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {recent.map((tender) => (
                <tr key={tender.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-[#0F172A]">
                    {tender.reference}
                  </td>
                  <td className="max-w-[220px] py-3.5 pr-4">
                    <Link
                      to={getBuyerTenderDetailsRoute(tender.id)}
                      className="line-clamp-1 font-medium text-[#0F172A] hover:text-[#059669] hover:underline"
                    >
                      {tender.title}
                    </Link>
                  </td>
                  <td className="py-3.5 pr-4 text-xs text-[#64748B]">
                    {tender.category}
                  </td>
                  <td className="py-3.5 pr-4 text-xs font-semibold text-[#0F172A]">
                    {formatLkr(tender.maxBudget)}
                  </td>
                  <td className="py-3.5 pr-4 text-xs text-[#64748B]">
                    {formatDateShort(tender.submissionDeadline)}
                  </td>
                  <td className="py-3.5 pr-4 text-xs font-semibold text-[#0F172A]">
                    {tender.quotationCount ?? 'Pending API'}
                  </td>
                  <td className="py-3.5 pr-4">
                    <TenderStatusBadge status={tender.status} />
                  </td>
                  <td className="py-3.5 text-right">
                    <Link to={getBuyerTenderDetailsRoute(tender.id)}>
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        View Details
                      </Button>
                    </Link>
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
