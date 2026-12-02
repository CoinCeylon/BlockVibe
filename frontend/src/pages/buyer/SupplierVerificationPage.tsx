import { AlertCircle, Lock, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { SupplierVerificationFilters } from '../../components/buyer/verification/SupplierVerificationFilters'
import { SupplierVerificationTable } from '../../components/buyer/verification/SupplierVerificationTable'
import type { BuyerVerificationRow } from '../../components/buyer/verification/SupplierVerificationTable'
import { DashboardLayout } from '../../components/layout'
import { Badge, Button, Card, EmptyState, Spinner } from '../../components/ui'
import { VerificationStats } from '../../components/verification/VerificationStats'
import { ROUTES } from '../../constants/routes'
import { useVerification } from '../../hooks/useVerification'
import { closeTenderForDemoEvaluation } from '../../services/tenderService'
import type { VerificationStatus } from '../../types/verification'
import { evaluateAggregateVerificationStatus } from '../../utils/eligibilityMatcher'

export function SupplierVerificationPage() {
  const {
    requirements,
    tenders,
    quotations,
    isLoading,
    error,
    refresh,
  } = useVerification()

  const [selectedTenderId, setSelectedTenderId] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState<VerificationStatus | 'ALL'>(
    'ALL',
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [closingDemo, setClosingDemo] = useState(false)

  const verificationRows: BuyerVerificationRow[] = useMemo(() => {
    return quotations
      .filter((q) => q.status !== 'Draft' && q.status !== 'Withdrawn')
      .map((quotation) => {
        const reqs = requirements.filter((r) => r.quotationId === quotation.id)
        const aggregate = evaluateAggregateVerificationStatus(reqs)

        let aggregateStatus: VerificationStatus = 'Pending'
        if (reqs.some((r) => r.status === 'Service Unavailable')) {
          aggregateStatus = 'Service Unavailable'
        } else if (reqs.some((r) => r.status === 'Failed' || r.status === 'Expired')) {
          aggregateStatus = 'Failed'
        } else if (aggregate.outcome === 'Passed') {
          aggregateStatus = 'Verified'
        } else if (reqs.some((r) => r.status === 'Credential Required')) {
          aggregateStatus = 'Credential Required'
        } else if (reqs.every((r) => r.status === 'Not Requested')) {
          aggregateStatus = 'Not Requested'
        }

        const latestUpdatedAt =
          reqs[0]?.updatedAt ?? quotation.updatedAt ?? quotation.createdAt

        return {
          quotation,
          requirements: reqs,
          aggregateStatus,
          latestUpdatedAt,
          proofSourceSummary:
            reqs[0]?.proofSourceLabel ?? 'Simulated Demo State',
        }
      })
  }, [quotations, requirements])

  const scopedRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return verificationRows.filter((row) => {
      const matchesTender =
        selectedTenderId === 'ALL' || row.quotation.tenderId === selectedTenderId
      const matchesStatus =
        statusFilter === 'ALL' || row.aggregateStatus === statusFilter

      const supplierName = row.quotation.isSealedPreDeadline
        ? ''
        : row.quotation.supplierInfo.organizationName.toLowerCase()
      const matchesQuery =
        !query ||
        row.quotation.submissionReference.toLowerCase().includes(query) ||
        row.quotation.tenderReference.toLowerCase().includes(query) ||
        (!row.quotation.isSealedPreDeadline &&
          (row.quotation.quotationReference.toLowerCase().includes(query) ||
            supplierName.includes(query)))

      return matchesTender && matchesStatus && matchesQuery
    })
  }, [verificationRows, selectedTenderId, statusFilter, searchQuery])

  const statsScope = useMemo(
    () =>
      selectedTenderId === 'ALL'
        ? verificationRows
        : verificationRows.filter(
            (r) => r.quotation.tenderId === selectedTenderId,
          ),
    [verificationRows, selectedTenderId],
  )

  const openTendersWithQuotes = useMemo(
    () => tenders.filter((t) => t.status === 'Open' && (t.quotationCount ?? 0) > 0),
    [tenders],
  )

  const handleCloseDemoDeadline = async (tenderId: string) => {
    setClosingDemo(true)
    try {
      await closeTenderForDemoEvaluation(tenderId)
      await refresh()
    } finally {
      setClosingDemo(false)
    }
  }

  return (
    <DashboardLayout
      title="Supplier Verification"
      subtitle="Monitor privacy-preserving supplier eligibility checks and quotation integrity statuses."
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'Supplier Verification' },
      ]}
    >
      <div className="space-y-6">
        <Card variant="dark" padding="md">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-[#10B981]">
                <Lock className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-white">
                    Midnight Privacy Verification Preparation (Demo Mode)
                  </h2>
                  <Badge variant="darkSurface" size="sm">
                    No Live Midnight SDK Connected
                  </Badge>
                </div>
                <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-300">
                  Pre-deadline submissions keep supplier identity, prices and
                  private attributes hidden. Once a tender closes, authorized
                  buyers inspect simulated verification outcomes without fake
                  zero-knowledge proof IDs or transaction hashes.
                </p>
              </div>
            </div>

            {openTendersWithQuotes.length > 0 && (
              <Button
                variant="primary"
                size="sm"
                isLoading={closingDemo}
                onClick={() =>
                  void handleCloseDemoDeadline(
                    selectedTenderId !== 'ALL' &&
                      tenders.find((t) => t.id === selectedTenderId)?.status ===
                        'Open'
                      ? selectedTenderId
                      : openTendersWithQuotes[0].id,
                  )
                }
              >
                Demo: Simulate Deadline Close (
                {openTendersWithQuotes[0].reference})
              </Button>
            )}
          </div>
        </Card>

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
              <Spinner size="lg" label="Loading verification dashboard" />
              <p className="text-sm text-[#64748B]">
                Loading supplier verification records...
              </p>
            </div>
          </Card>
        ) : (
          <>
            <VerificationStats
              totalQuotations={statsScope.length}
              pendingCount={
                statsScope.filter((r) =>
                  ['Not Requested', 'Pending', 'Processing'].includes(
                    r.aggregateStatus,
                  ),
                ).length
              }
              verifiedCount={
                statsScope.filter((r) => r.aggregateStatus === 'Verified').length
              }
              failedCount={
                statsScope.filter((r) =>
                  ['Failed', 'Expired', 'Service Unavailable'].includes(
                    r.aggregateStatus,
                  ),
                ).length
              }
              manualReviewCount={
                statsScope.filter(
                  (r) => r.aggregateStatus === 'Credential Required',
                ).length
              }
            />

            <SupplierVerificationFilters
              selectedTenderId={selectedTenderId}
              statusFilter={statusFilter}
              searchQuery={searchQuery}
              tenders={tenders}
              resultCount={scopedRows.length}
              onTenderChange={setSelectedTenderId}
              onStatusChange={setStatusFilter}
              onSearchChange={setSearchQuery}
              onClearFilters={() => {
                setSelectedTenderId('ALL')
                setStatusFilter('ALL')
                setSearchQuery('')
              }}
            />

            {scopedRows.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="No matching verification rows"
                description="Adjust your tender, status or search filters."
              />
            ) : (
              <SupplierVerificationTable rows={scopedRows} />
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
