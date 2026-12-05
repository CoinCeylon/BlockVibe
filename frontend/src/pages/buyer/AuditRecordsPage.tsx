import { RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { AuditEventTable } from '../../components/audit/AuditEventTable'
import { AuditFilters } from '../../components/audit/AuditFilters'
import { DisclosureNotice } from '../../components/audit/DisclosureNotice'
import { DashboardLayout } from '../../components/layout/DashboardLayout'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { ROUTES } from '../../constants/routes'
import { useAuditEvents } from '../../hooks/useAuditRecords'
import { buildAuditEventsCsv, downloadCsvFile } from '../../utils/reportExport'

export function AuditRecordsPage() {
  const { events, isLoading, error, reload } = useAuditEvents()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return events.filter((evt) => {
      if (category !== 'All' && evt.category !== category) return false
      if (!q) return true
      return (
        evt.tenderReference.toLowerCase().includes(q) ||
        evt.eventType.toLowerCase().includes(q) ||
        evt.actor.toLowerCase().includes(q) ||
        evt.description.toLowerCase().includes(q) ||
        evt.outcome.toLowerCase().includes(q)
      )
    })
  }, [events, search, category])

  return (
    <DashboardLayout
      title="Buyer Audit Records"
      subtitle="Chronological shared audit log spanning tenders, evaluations, Midnight verification outcomes, deliveries, and escrow transactions."
      breadcrumbs={[
        { label: 'Buyer Dashboard', href: ROUTES.BUYER_DASHBOARD },
        { label: 'Audit Records' },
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
        <DisclosureNotice
          readOnly={false}
          title="Shared Procurement Audit Log (Application Demo Mode)"
          description="Displays unified procurement audit records shared with the Auditor workspace. Application demo logs and local hash comparisons are distinct from on-chain Midnight or Cardano transactions."
        />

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
            <AuditFilters
              search={search}
              category={category}
              onSearchChange={setSearch}
              onCategoryChange={setCategory}
              onExportCsv={() => {
                const csv = buildAuditEventsCsv(filtered)
                downloadCsvFile('fairtender-buyer-audit-records.csv', csv)
              }}
            />
            <AuditEventTable events={filtered} />
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
