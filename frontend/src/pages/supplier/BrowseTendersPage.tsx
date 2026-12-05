import { AlertCircle, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DashboardLayout } from '../../components/layout'
import { AvailableTenderCard } from '../../components/supplier/tenders/AvailableTenderCard'
import { AvailableTenderFilters } from '../../components/supplier/tenders/AvailableTenderFilters'
import type {
  AvailableTenderSort,
  BudgetRangeFilter,
  DeadlineFilter,
} from '../../components/supplier/tenders/AvailableTenderFilters'
import { Button, Card, EmptyState, Spinner } from '../../components/ui'
import { ROUTES } from '../../constants/routes'
import { useAvailableTenders } from '../../hooks/useAvailableTenders'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { useSupplierQuotations } from '../../hooks/useSupplierQuotations'
import type { ProcurementCategory } from '../../types/procurement'
import { getDeadlineRemainingInfo } from '../../utils/quotationCalculations'

const PAGE_SIZE = 6

export function BrowseTendersPage() {
  const { isIntegrationMode } = useIntegrationMode()
  const {
    tenders,
    offset,
    limit,
    hasMore,
    isLoading,
    error,
    nextBackendPage,
    previousBackendPage,
  } = useAvailableTenders()
  const { quotations } = useSupplierQuotations(false)

  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<
    ProcurementCategory | 'ALL'
  >('ALL')
  const [budgetRange, setBudgetRange] = useState<BudgetRangeFilter>('ALL')
  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilter>('ALL')
  const [sortBy, setSortBy] = useState<AvailableTenderSort>('closing_soon')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [currentPage, setCurrentPage] = useState(1)

  const supplierStatusByTender = useMemo(() => {
    const map = new Map<string, string>()
    for (const q of quotations) {
      if (q.status !== 'Withdrawn') {
        map.set(q.tenderId, q.status)
      }
    }
    return map
  }, [quotations])

  const filteredTenders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()

    const matching = tenders.filter((tender) => {
      const deadlineInfo = getDeadlineRemainingInfo(tender.submissionDeadline)
      if (deadlineInfo.isExpired) {
        return false
      }

      const matchesQuery =
        !query ||
        tender.title.toLowerCase().includes(query) ||
        tender.category.toLowerCase().includes(query) ||
        tender.reference.toLowerCase().includes(query) ||
        tender.organizationName.toLowerCase().includes(query)

      const matchesCategory =
        categoryFilter === 'ALL' || tender.category === categoryFilter

      const matchesBudget =
        budgetRange === 'ALL' ||
        (budgetRange === 'UNDER_1M' && tender.maxBudget < 1000000) ||
        (budgetRange === '1M_TO_2_5M' &&
          tender.maxBudget >= 1000000 &&
          tender.maxBudget <= 2500000) ||
        (budgetRange === 'OVER_2_5M' && tender.maxBudget > 2500000)

      const matchesDeadline =
        deadlineFilter === 'ALL' ||
        (deadlineFilter === 'NEXT_7_DAYS' && deadlineInfo.daysLeft <= 7) ||
        (deadlineFilter === 'NEXT_30_DAYS' && deadlineInfo.daysLeft <= 30)

      return (
        matchesQuery &&
        matchesCategory &&
        matchesBudget &&
        matchesDeadline
      )
    })

    return [...matching].sort((a, b) => {
      if (sortBy === 'newest') {
        return (
          new Date(b.publishedAt ?? b.createdAt).getTime() -
          new Date(a.publishedAt ?? a.createdAt).getTime()
        )
      }
      if (sortBy === 'budget_desc') {
        return b.maxBudget - a.maxBudget
      }
      return (
        new Date(a.submissionDeadline).getTime() -
        new Date(b.submissionDeadline).getTime()
      )
    })
  }, [tenders, searchQuery, categoryFilter, budgetRange, deadlineFilter, sortBy])

  const totalPages = Math.max(1, Math.ceil(filteredTenders.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedTenders = filteredTenders.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const handleClearFilters = () => {
    setSearchQuery('')
    setCategoryFilter('ALL')
    setBudgetRange('ALL')
    setDeadlineFilter('ALL')
    setSortBy('closing_soon')
    setCurrentPage(1)
  }

  return (
    <DashboardLayout
      title="Browse Open Tenders"
      subtitle="Discover published procurement tenders open for confidential supplier quotations."
      breadcrumbs={[
        { label: 'Supplier Portal', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'Browse Tenders' },
      ]}
    >
      <div className="space-y-5">
        <AvailableTenderFilters
          searchQuery={searchQuery}
          categoryFilter={categoryFilter}
          budgetRange={budgetRange}
          deadlineFilter={deadlineFilter}
          sortBy={sortBy}
          viewMode={viewMode}
          resultCount={filteredTenders.length}
          onSearchChange={(val) => {
            setSearchQuery(val)
            setCurrentPage(1)
          }}
          onCategoryChange={(val) => {
            setCategoryFilter(val)
            setCurrentPage(1)
          }}
          onBudgetRangeChange={(val) => {
            setBudgetRange(val)
            setCurrentPage(1)
          }}
          onDeadlineFilterChange={(val) => {
            setDeadlineFilter(val)
            setCurrentPage(1)
          }}
          onSortChange={(val) => {
            setSortBy(val)
            setCurrentPage(1)
          }}
          onViewModeChange={setViewMode}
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
              <Spinner size="lg" label="Loading open tenders" />
              <p className="text-sm text-[#64748B]">
                Loading available procurement opportunities...
              </p>
            </div>
          </Card>
        ) : paginatedTenders.length === 0 ? (
          <EmptyState
            icon={Search}
            title={
              isIntegrationMode && tenders.length === 0
                ? 'No published tenders available yet'
                : 'No matching open tenders'
            }
            description={
              isIntegrationMode && tenders.length === 0
                ? 'GET /tenders returned an empty list. Tender publication endpoint is not yet implemented in Stage 2 Integration Mode.'
                : 'Adjust your search or filters, or publish a new tender from the Buyer workspace to see it appear here automatically.'
            }
            action={
              <Button variant="outline" size="sm" onClick={handleClearFilters}>
                Clear Filters
              </Button>
            }
          />
        ) : (
          <>
            <div
              className={
                viewMode === 'grid'
                  ? 'grid gap-5 md:grid-cols-2'
                  : 'flex flex-col gap-4'
              }
            >
              {paginatedTenders.map((tender) => (
                <AvailableTenderCard
                  key={tender.id}
                  tender={tender}
                  layout={viewMode}
                  existingStatusLabel={supplierStatusByTender.get(tender.id)}
                />
              ))}
            </div>

            {(totalPages > 1 || offset > 0 || hasMore) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs text-[#64748B]">
                <span>
                  Page <strong className="text-[#0F172A]">{safePage}</strong> of{' '}
                  <strong className="text-[#0F172A]">{totalPages}</strong>
                  {isIntegrationMode && (
                    <span className="ml-2 text-[11px] text-[#64748B]">
                      (API window offset {offset}, limit {limit})
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-2">
                  {isIntegrationMode && (offset > 0 || hasMore) && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={offset === 0}
                        onClick={() => {
                          setCurrentPage(1)
                          previousBackendPage()
                        }}
                      >
                        Prev API Batch
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!hasMore}
                        onClick={() => {
                          setCurrentPage(1)
                          nextBackendPage()
                        }}
                      >
                        Next API Batch
                      </Button>
                    </>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    leftIcon={<ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    rightIcon={
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
