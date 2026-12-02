import { AlertCircle, ChevronLeft, ChevronRight, FilePlus2, FolderKanban } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { TenderCard } from '../../components/buyer/tenders/TenderCard'
import { TenderFilters } from '../../components/buyer/tenders/TenderFilters'
import type { TenderSortField } from '../../components/buyer/tenders/TenderFilters'
import { TenderTable } from '../../components/buyer/tenders/TenderTable'
import { DashboardLayout } from '../../components/layout'
import { Button, Card, EmptyState, Input, Modal, Spinner } from '../../components/ui'
import { ROUTES } from '../../constants/routes'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { useTenders } from '../../hooks/useTenders'
import type { ProcurementCategory, TenderStatus } from '../../types/procurement'
import type { Tender } from '../../types/tender'

const PAGE_SIZE = 6

export function MyTendersPage() {
  const { isIntegrationMode } = useIntegrationMode()
  const {
    tenders,
    limit,
    offset,
    hasMore,
    isLoading,
    actionBusyId,
    error,
    nextBackendPage,
    previousBackendPage,
    publishDraft,
    duplicateTender,
    removeDraft,
    cancelExistingTender,
  } = useTenders()

  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<
    ProcurementCategory | 'ALL'
  >('ALL')
  const [statusFilter, setStatusFilter] = useState<TenderStatus | 'ALL'>('ALL')
  const [sortBy, setSortBy] = useState<TenderSortField>('createdAt_desc')
  const [currentPage, setCurrentPage] = useState(1)

  const [draftToDelete, setDraftToDelete] = useState<Tender | null>(null)
  const [tenderToCancel, setTenderToCancel] = useState<Tender | null>(null)
  const [cancelReason, setCancelReason] = useState(
    'Procurement requirements changed.',
  )
  const [cancelReasonError, setCancelReasonError] = useState<string | null>(
    null,
  )

  const filteredTenders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()

    const matching = tenders.filter((tender) => {
      const matchesQuery =
        !query ||
        tender.title.toLowerCase().includes(query) ||
        tender.reference.toLowerCase().includes(query)
      const matchesCategory =
        categoryFilter === 'ALL' || tender.category === categoryFilter
      const matchesStatus =
        statusFilter === 'ALL' || tender.status === statusFilter
      return matchesQuery && matchesCategory && matchesStatus
    })

    return [...matching].sort((a, b) => {
      if (sortBy === 'deadline_asc') {
        return (
          new Date(a.submissionDeadline).getTime() -
          new Date(b.submissionDeadline).getTime()
        )
      }
      if (sortBy === 'budget_desc') {
        return b.maxBudget - a.maxBudget
      }
      if (sortBy === 'budget_asc') {
        return a.maxBudget - b.maxBudget
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
  }, [tenders, searchQuery, categoryFilter, statusFilter, sortBy])

  const totalPages = Math.max(1, Math.ceil(filteredTenders.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedTenders = filteredTenders.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const handleClearFilters = () => {
    setSearchQuery('')
    setCategoryFilter('ALL')
    setStatusFilter('ALL')
    setSortBy('createdAt_desc')
    setCurrentPage(1)
  }

  const handleConfirmDelete = async () => {
    if (!draftToDelete) return
    const target = draftToDelete
    setDraftToDelete(null)
    await removeDraft(target.id)
  }

  const handleConfirmCancel = async () => {
    if (!tenderToCancel) return
    if (isIntegrationMode && cancelReason.trim().length < 3) {
      setCancelReasonError('Cancellation reason must be at least 3 characters.')
      return
    }
    const target = tenderToCancel
    const reason = cancelReason.trim()
    setTenderToCancel(null)
    setCancelReasonError(null)
    await cancelExistingTender(target, reason)
  }

  return (
    <DashboardLayout
      title="My Tenders"
      subtitle="Manage drafts, published tenders, evaluation readiness and tender lifecycle actions."
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'My Tenders' },
      ]}
      actions={
        <Link to={ROUTES.BUYER_CREATE_TENDER}>
          <Button
            variant="primary"
            size="md"
            leftIcon={<FilePlus2 className="h-4 w-4" aria-hidden="true" />}
          >
            Create Tender
          </Button>
        </Link>
      }
    >
      <div className="space-y-5">
        <TenderFilters
          searchQuery={searchQuery}
          categoryFilter={categoryFilter}
          statusFilter={statusFilter}
          sortBy={sortBy}
          resultCount={filteredTenders.length}
          onSearchChange={(val) => {
            setSearchQuery(val)
            setCurrentPage(1)
          }}
          onCategoryChange={(val) => {
            setCategoryFilter(val)
            setCurrentPage(1)
          }}
          onStatusChange={(val) => {
            setStatusFilter(val)
            setCurrentPage(1)
          }}
          onSortChange={(val) => {
            setSortBy(val)
            setCurrentPage(1)
          }}
          onClearFilters={handleClearFilters}
        />

        {isIntegrationMode && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
            <span className="font-semibold">Stage 2 Tender API Active:</span>{' '}
            Showing tenders loaded via{' '}
            <code className="font-mono">GET /tenders?limit={limit}&amp;offset={offset}</code>.
            Filters operate on the currently loaded page; draft publication, duplication, and hard deletion await backend endpoints.
          </div>
        )}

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
              <Spinner size="lg" label="Loading tenders" />
              <p className="text-sm text-[#64748B]">Loading tender records...</p>
            </div>
          </Card>
        ) : paginatedTenders.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No matching tenders found"
            description="Try adjusting your search query, category or status filters, or create a new tender."
            action={
              <div className="flex flex-wrap items-center gap-2.5">
                <Button variant="outline" size="sm" onClick={handleClearFilters}>
                  Clear Filters
                </Button>
                <Link to={ROUTES.BUYER_CREATE_TENDER}>
                  <Button variant="primary" size="sm">
                    Create Tender
                  </Button>
                </Link>
              </div>
            }
          />
        ) : (
          <>
            <TenderTable
              tenders={paginatedTenders}
              busyTenderId={actionBusyId}
              onPublishDraft={(tender) => void publishDraft(tender.id)}
              onDuplicate={(tender) => void duplicateTender(tender.id)}
              onRequestDeleteDraft={setDraftToDelete}
              onRequestCancelTender={setTenderToCancel}
            />

            <div className="grid gap-4 lg:hidden">
              {paginatedTenders.map((tender) => (
                <TenderCard
                  key={tender.id}
                  tender={tender}
                  isBusy={actionBusyId === tender.id}
                  onPublishDraft={(t) => void publishDraft(t.id)}
                  onDuplicate={(t) => void duplicateTender(t.id)}
                  onRequestDeleteDraft={setDraftToDelete}
                  onRequestCancelTender={setTenderToCancel}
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
                      (Loaded {tenders.length} records at offset {offset})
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

      {/* Delete Draft Confirmation */}
      <Modal
        isOpen={Boolean(draftToDelete)}
        onClose={() => setDraftToDelete(null)}
        title="Delete Draft Tender"
        description="This removes the draft tender from the local demonstration store."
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
              onClick={() => void handleConfirmDelete()}
            >
              Delete Draft
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#64748B]">
          Are you sure you want to delete draft{' '}
          <span className="font-semibold text-[#0F172A]">
            {draftToDelete?.reference} — {draftToDelete?.title}
          </span>
          ?
        </p>
      </Modal>

      {/* Cancel Tender Confirmation */}
      <Modal
        isOpen={Boolean(tenderToCancel)}
        onClose={() => {
          setTenderToCancel(null)
          setCancelReasonError(null)
        }}
        title={isIntegrationMode ? 'Cancel Draft Tender' : 'Cancel Published Tender'}
        description={
          isIntegrationMode
            ? 'Cancelling marks this uncommitted draft as cancelled and retains audit history.'
            : 'Cancelling stops further quotation intake in the demo workflow.'
        }
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setTenderToCancel(null)
                setCancelReasonError(null)
              }}
            >
              Keep Tender
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => void handleConfirmCancel()}
            >
              Confirm Cancel
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-[#64748B]">
            Confirm cancellation of{' '}
            <span className="font-semibold text-[#0F172A]">
              {tenderToCancel?.reference} — {tenderToCancel?.title}
            </span>
            . Existing records remain visible with Cancelled status.
          </p>
          {isIntegrationMode && (
            <Input
              label="Cancellation Reason"
              value={cancelReason}
              onChange={(e) => {
                setCancelReason(e.target.value)
                setCancelReasonError(null)
              }}
              error={cancelReasonError ?? undefined}
              placeholder="e.g. Procurement requirements changed."
              required
            />
          )}
        </div>
      </Modal>
    </DashboardLayout>
  )
}
