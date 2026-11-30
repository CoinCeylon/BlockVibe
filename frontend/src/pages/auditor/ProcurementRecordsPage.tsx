import { RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DisclosureNotice } from '../../components/audit/DisclosureNotice'
import { ProcurementAuditFilters } from '../../components/auditor/procurement/ProcurementAuditFilters'
import { ProcurementAuditTable } from '../../components/auditor/procurement/ProcurementAuditTable'
import { DashboardLayout } from '../../components/layout'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { ROUTES } from '../../constants/routes'
import { useAuditorOverview } from '../../hooks/useAuditRecords'
import { AUDITOR_DISCLOSURE_POLICY_TEXT } from '../../services/auditService'
import type { AuditFilterState } from '../../types/audit'

export function ProcurementRecordsPage() {
  const { summaries, isLoading, error, reload } = useAuditorOverview()
  const [filters, setFilters] = useState<AuditFilterState>({
    search: '',
    category: 'All',
    organization: 'All',
    status: 'All',
    dateFrom: '',
    dateTo: '',
    sortBy: 'updated_desc',
  })

  const filtered = useMemo(() => {
    const q = filters.search.trim().toLowerCase()
    const matches = summaries.filter((item) => {
      if (filters.category !== 'All' && item.category !== filters.category)
        return false
      if (
        filters.organization !== 'All' &&
        item.purchasingOrganization !== filters.organization
      )
        return false
      if (filters.status !== 'All' && item.tenderStatus !== filters.status)
        return false
      if (filters.dateFrom && item.createdAt.slice(0, 10) < filters.dateFrom)
        return false
      if (filters.dateTo && item.createdAt.slice(0, 10) > filters.dateTo)
        return false
      if (!q) return true
      return (
        item.tenderReference.toLowerCase().includes(q) ||
        item.tenderTitle.toLowerCase().includes(q) ||
        item.purchasingOrganization.toLowerCase().includes(q)
      )
    })

    return [...matches].sort((a, b) => {
      if (filters.sortBy === 'updated_asc') {
        return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
      }
      if (filters.sortBy === 'reference_asc') {
        return a.tenderReference.localeCompare(b.tenderReference)
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    })
  }, [summaries, filters])

  return (
    <DashboardLayout
      title="Procurement Records"
      subtitle="Read-only inspection of published tender rules, evaluation completeness, delivery acceptance, and settlement."
      breadcrumbs={[
        { label: 'Auditor Portal', href: ROUTES.AUDITOR_DASHBOARD },
        { label: 'Procurement Records' },
      ]}
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => void reload()}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Refresh
        </Button>
      }
    >
      <div className="space-y-6">
        <DisclosureNotice description={AUDITOR_DISCLOSURE_POLICY_TEXT} />

        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            {error}
          </div>
        ) : null}

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner />
          </div>
        ) : (
          <>
            <ProcurementAuditFilters
              filters={filters}
              summaries={summaries}
              onChange={setFilters}
            />
            <ProcurementAuditTable summaries={filtered} />
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
