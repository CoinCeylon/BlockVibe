import { AlertCircle, ChevronLeft, ChevronRight, FileSpreadsheet, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DashboardLayout } from '../../components/layout'
import { SupplierQuotationFilters } from '../../components/supplier/quotations/SupplierQuotationFilters'
import type {
  SupplierDateFilter,
  SupplierQuotationSort,
} from '../../components/supplier/quotations/SupplierQuotationFilters'
import { SupplierQuotationTable } from '../../components/supplier/quotations/SupplierQuotationTable'
import { Button, Card, EmptyState, Modal, Spinner } from '../../components/ui'
import { ROUTES } from '../../constants/routes'
import { useSupplierQuotations } from '../../hooks/useSupplierQuotations'
import type {
  QuotationRecord,
  QuotationSubmissionStatus,
} from '../../types/quotation'

const PAGE_SIZE = 8

export function MyQuotationsPage() {
  const {
    quotations,
    isLoading,
    busyId,
    error,
    removeDraft,
    withdrawSubmission,
  } = useSupplierQuotations()

  const [referenceNowMs] = useState(() => Date.now())
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<
    QuotationSubmissionStatus | 'ALL'
  >('ALL')
  const [dateFilter, setDateFilter] = useState<SupplierDateFilter>('ALL')
  const [sortBy, setSortBy] = useState<SupplierQuotationSort>('updated_desc')
  const [currentPage, setCurrentPage] = useState(1)

  const [draftToDelete, setDraftToDelete] = useState<QuotationRecord | null>(
    null,
  )
  const [quoteToWithdraw, setQuoteToWithdraw] =
    useState<QuotationRecord | null>(null)

  const filteredQuotations = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()

    const matching = quotations.filter((q) => {
      const matchesQuery =
        !query ||
        q.quotationReference.toLowerCase().includes(query) ||
        q.tenderReference.toLowerCase().includes(query) ||
        q.tenderTitle.toLowerCase().includes(query)

      const matchesStatus = statusFilter === 'ALL' || q.status === statusFilter

      const updatedMs = new Date(q.updatedAt).getTime()
      const daysAgo = (referenceNowMs - updatedMs) / (1000 * 60 * 60 * 24)
      const matchesDate =
        dateFilter === 'ALL' ||
        (dateFilter === 'LAST_7_DAYS' && daysAgo <= 7) ||
        (dateFilter === 'LAST_30_DAYS' && daysAgo <= 30)

      return matchesQuery && matchesStatus && matchesDate
    })

    return [...matching].sort((a, b) => {
      if (sortBy === 'amount_asc') {
        return a.pricing.totalAmount - b.pricing.totalAmount
      }
      if (sortBy === 'amount_desc') {
        return b.pricing.totalAmount - a.pricing.totalAmount
      }
      if (sortBy === 'deadline_asc') {
        return (
          new Date(a.tenderDeadline).getTime() -
          new Date(b.tenderDeadline).getTime()
        )
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    })
  }, [quotations, searchQuery, statusFilter, dateFilter, sortBy, referenceNowMs])

  const totalPages = Math.max(
    1,
    Math.ceil(filteredQuotations.length / PAGE_SIZE),
  )
  const safePage = Math.min(currentPage, totalPages)
  const paginated = filteredQuotations.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const handleClearFilters = () => {
    setSearchQuery('')
    setStatusFilter('ALL')
    setDateFilter('ALL')
    setSortBy('updated_desc')
    setCurrentPage(1)
  }

  const handleConfirmDeleteDraft = async () => {
    if (!draftToDelete) return
    const target = draftToDelete
    setDraftToDelete(null)
    await removeDraft(target.id)
  }

  const handleConfirmWithdraw = async () => {
    if (!quoteToWithdraw) return
    const target = quoteToWithdraw
    setQuoteToWithdraw(null)
    await withdrawSubmission(target.id)
  }

  return (
    <DashboardLayout
      title="My Quotations"
      subtitle="Manage your supplier drafts, submitted quotations and pre-deadline withdrawals."
      breadcrumbs={[
        { label: 'Supplier Portal', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'My Quotations' },
      ]}
      actions={
        <Link to={ROUTES.SUPPLIER_BROWSE_TENDERS}>
          <Button
            variant="primary"
            size="md"
            leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          >
            Browse Open Tenders
          </Button>
        </Link>
      }
    >
      <div className="space-y-5">
        <SupplierQuotationFilters
          searchQuery={searchQuery}
          statusFilter={statusFilter}
          dateFilter={dateFilter}
          sortBy={sortBy}
          resultCount={filteredQuotations.length}
          onSearchChange={(val) => {
            setSearchQuery(val)
            setCurrentPage(1)
          }}
          onStatusChange={(val) => {
            setStatusFilter(val)
            setCurrentPage(1)
          }}
          onDateFilterChange={(val) => {
            setDateFilter(val)
            setCurrentPage(1)
          }}
          onSortChange={(val) => {
            setSortBy(val)
            setCurrentPage(1)
          }}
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
              <Spinner size="lg" label="Loading supplier quotations" />
              <p className="text-sm text-[#64748B]">
                Loading your quotation records...
              </p>
            </div>
          </Card>
        ) : paginated.length === 0 ? (
          <EmptyState
            icon={FileSpreadsheet}
            title="No quotations found"
            description="No quotations belong to this demo supplier account matching your current filters."
            action={
              <div className="flex flex-wrap gap-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleClearFilters}
                >
                  Clear Filters
                </Button>
                <Link to={ROUTES.SUPPLIER_BROWSE_TENDERS}>
                  <Button variant="primary" size="sm">
                    Browse Open Tenders
                  </Button>
                </Link>
              </div>
            }
          />
        ) : (
          <>
            <SupplierQuotationTable
              quotations={paginated}
              busyId={busyId}
              onRequestDeleteDraft={setDraftToDelete}
              onRequestWithdraw={setQuoteToWithdraw}
            />

            {totalPages > 1 && (
              <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs text-[#64748B]">
                <span>
                  Page <strong className="text-[#0F172A]">{safePage}</strong> of{' '}
                  <strong className="text-[#0F172A]">{totalPages}</strong>
                </span>
                <div className="flex items-center gap-2">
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

      {/* Delete Draft Confirmation */}
      <Modal
        isOpen={Boolean(draftToDelete)}
        onClose={() => setDraftToDelete(null)}
        title="Delete Quotation Draft"
        description="This permanently removes the draft from the demo procurement store."
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDraftToDelete(null)}
            >
              Keep Draft
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => void handleConfirmDeleteDraft()}
            >
              Delete Draft
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#64748B]">
          Delete draft{' '}
          <span className="font-mono font-semibold text-[#0F172A]">
            {draftToDelete?.quotationReference}
          </span>{' '}
          for {draftToDelete?.tenderTitle}?
        </p>
      </Modal>

      {/* Withdraw Submission Confirmation */}
      <Modal
        isOpen={Boolean(quoteToWithdraw)}
        onClose={() => setQuoteToWithdraw(null)}
        title="Withdraw Submitted Quotation"
        description="Withdrawing removes your bid from active consideration and updates the buyer's quotation count."
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setQuoteToWithdraw(null)}
            >
              Keep Submission
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => void handleConfirmWithdraw()}
            >
              Confirm Withdraw
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#64748B]">
          Are you sure you want to withdraw{' '}
          <span className="font-mono font-semibold text-[#0F172A]">
            {quoteToWithdraw?.quotationReference}
          </span>{' '}
          from {quoteToWithdraw?.tenderReference}?
        </p>
      </Modal>
    </DashboardLayout>
  )
}
