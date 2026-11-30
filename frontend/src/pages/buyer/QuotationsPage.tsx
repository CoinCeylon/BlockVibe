import { AlertCircle, FileSpreadsheet, Lock } from 'lucide-react'
import { useMemo, useState } from 'react'
import { QuotationFilters } from '../../components/buyer/quotations/QuotationFilters'
import { QuotationTable } from '../../components/buyer/quotations/QuotationTable'
import { DashboardLayout } from '../../components/layout'
import { Badge, Button, Card, EmptyState, Spinner } from '../../components/ui'
import { ROUTES } from '../../constants/routes'
import { useQuotations } from '../../hooks/useQuotations'
import type { QuotationSubmissionStatus } from '../../types/quotation'

export function QuotationsPage() {
  const { quotations, tenders, isLoading, error } = useQuotations()
  const [searchQuery, setSearchQuery] = useState('')
  const [tenderFilter, setTenderFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState<
    QuotationSubmissionStatus | 'ALL'
  >('ALL')

  const filteredQuotations = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return quotations.filter((quotation) => {
      const matchesQuery =
        !query ||
        quotation.submissionReference.toLowerCase().includes(query) ||
        quotation.tenderReference.toLowerCase().includes(query) ||
        quotation.tenderTitle.toLowerCase().includes(query) ||
        quotation.anonymousLabel.toLowerCase().includes(query)
      const matchesTender =
        tenderFilter === 'ALL' || quotation.tenderId === tenderFilter
      const matchesStatus =
        statusFilter === 'ALL' || quotation.status === statusFilter
      return matchesQuery && matchesTender && matchesStatus
    })
  }, [quotations, searchQuery, tenderFilter, statusFilter])

  const handleClearFilters = () => {
    setSearchQuery('')
    setTenderFilter('ALL')
    setStatusFilter('ALL')
  }

  return (
    <DashboardLayout
      title="Quotations Monitoring"
      subtitle="Monitor anonymous supplier submissions, document statuses and pre-deadline sealed presentation."
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'Quotations' },
      ]}
    >
      <div className="space-y-5">
        {/* Honest privacy presentation disclaimer */}
        <Card variant="dark" padding="md">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-[#10B981]">
                <Lock className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Pre-Deadline Sealed Quotation Presentation
                </h2>
                <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-300">
                  For open tenders before their submission deadline (such as
                  FT-2026-001), supplier identities, quotation prices and
                  attached documents are hidden in the buyer UI using anonymous
                  submission references. Real cryptographic privacy, sealed-bid
                  access control and zero-knowledge verification require backend
                  services and Midnight integration in upcoming phases.
                </p>
              </div>
            </div>
            <Badge variant="darkSurface" size="sm">
              UI Demo Presentation
            </Badge>
          </div>
        </Card>

        <QuotationFilters
          searchQuery={searchQuery}
          tenderFilter={tenderFilter}
          statusFilter={statusFilter}
          tenders={tenders}
          resultCount={filteredQuotations.length}
          onSearchChange={setSearchQuery}
          onTenderChange={setTenderFilter}
          onStatusChange={setStatusFilter}
          onClearFilters={handleClearFilters}
        />

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {isLoading ? (
          <Card variant="default" padding="lg">
            <div className="flex flex-col items-center justify-center gap-3 py-12">
              <Spinner size="lg" label="Loading quotations" />
              <p className="text-sm text-[#64748B]">
                Loading quotation submission records...
              </p>
            </div>
          </Card>
        ) : filteredQuotations.length === 0 ? (
          <EmptyState
            icon={FileSpreadsheet}
            title="No matching quotation records"
            description="Adjust your tender, status or search filters to view supplier submission records."
            action={
              <Button variant="outline" size="sm" onClick={handleClearFilters}>
                Clear Filters
              </Button>
            }
          />
        ) : (
          <QuotationTable quotations={filteredQuotations} />
        )}
      </div>
    </DashboardLayout>
  )
}
