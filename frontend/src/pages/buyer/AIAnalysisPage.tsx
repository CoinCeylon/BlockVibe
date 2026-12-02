import { AlertCircle, ArrowRight, FileSearch, Lock, Scale } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnalysisFilters } from '../../components/buyer/analysis/AnalysisFilters'
import { AnalysisStats } from '../../components/buyer/analysis/AnalysisStats'
import { AnalysisTable } from '../../components/buyer/analysis/AnalysisTable'
import { DashboardLayout } from '../../components/layout'
import { Badge, Button, Card, EmptyState, Spinner } from '../../components/ui'
import {
  getBuyerTenderComparisonRoute,
  ROUTES,
} from '../../constants/routes'
import { useDocumentAnalysis } from '../../hooks/useDocumentAnalysis'
import type { DocumentAnalysisStatus } from '../../types/analysis'

export function AIAnalysisPage() {
  const {
    records,
    tenders,
    quotations,
    isLoading,
    busyQuotationId,
    error,
    runDemoAnalysis,
    closeTenderDeadlineDemo,
  } = useDocumentAnalysis()

  const [selectedTenderId, setSelectedTenderId] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState<
    DocumentAnalysisStatus | 'ALL'
  >('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [closingDemo, setClosingDemo] = useState(false)

  const quotationsById = useMemo(
    () => new Map(quotations.map((q) => [q.id, q])),
    [quotations],
  )

  const selectedTender = useMemo(
    () => tenders.find((t) => t.id === selectedTenderId) ?? null,
    [tenders, selectedTenderId],
  )

  const scopedRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return records.filter((record) => {
      const matchesTender =
        selectedTenderId === 'ALL' || record.tenderId === selectedTenderId
      const matchesStatus =
        statusFilter === 'ALL' || record.status === statusFilter
      const matchesQuery =
        !query ||
        record.quotationReference.toLowerCase().includes(query) ||
        record.submissionReference.toLowerCase().includes(query) ||
        record.tenderReference.toLowerCase().includes(query) ||
        record.documentName.toLowerCase().includes(query)

      return matchesTender && matchesStatus && matchesQuery
    })
  }, [records, selectedTenderId, statusFilter, searchQuery])

  const statsScope = useMemo(
    () =>
      selectedTenderId === 'ALL'
        ? records
        : records.filter((r) => r.tenderId === selectedTenderId),
    [records, selectedTenderId],
  )

  const openTendersWithQuotes = useMemo(
    () => tenders.filter((t) => t.status === 'Open' && (t.quotationCount ?? 0) > 0),
    [tenders],
  )

  const handleClearFilters = () => {
    setSelectedTenderId('ALL')
    setStatusFilter('ALL')
    setSearchQuery('')
  }

  const handleCloseDemoDeadline = async (tenderId: string) => {
    setClosingDemo(true)
    try {
      await closeTenderDeadlineDemo(tenderId)
    } finally {
      setClosingDemo(false)
    }
  }

  const comparisonTargetTenderId =
    selectedTenderId !== 'ALL'
      ? selectedTenderId
      : tenders.find((t) => t.status !== 'Draft' && (t.quotationCount ?? 0) > 0)?.id

  return (
    <DashboardLayout
      title="AI Document Intelligence"
      subtitle="Inspect simulated AI quotation extraction, specification matching, inconsistency findings and human review workflows."
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'AI Document Analysis' },
      ]}
      actions={
        comparisonTargetTenderId && (
          <Link to={getBuyerTenderComparisonRoute(comparisonTargetTenderId)}>
            <Button
              variant="primary"
              size="md"
              leftIcon={<Scale className="h-4 w-4" aria-hidden="true" />}
              rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
            >
              Open Quotation Comparison
            </Button>
          </Link>
        )
      }
    >
      <div className="space-y-6">
        {/* Honest Demo Simulation & Pre-Deadline Privacy Banner */}
        <Card variant="dark" padding="md">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-[#10B981]">
                <Lock className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-white">
                    Simulated AI Document Intelligence &amp; Pre-Deadline Guard
                  </h2>
                  <Badge variant="darkSurface" size="sm">
                    Phase 6 Demo Interface
                  </Badge>
                </div>
                <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-300">
                  Document analysis results shown here are simulated frontend
                  demonstration records. Open tenders before their submission
                  deadline keep supplier names, prices and extracted fields
                  sealed. Real OCR, AI extraction and access control will
                  connect in backend/AI integration.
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
                    selectedTender?.status === 'Open'
                      ? selectedTender.id
                      : openTendersWithQuotes[0].id,
                  )
                }
              >
                Demo: Simulate Deadline Close (
                {selectedTender?.status === 'Open'
                  ? selectedTender.reference
                  : openTendersWithQuotes[0].reference}
                )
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
              <Spinner size="lg" label="Loading AI analysis records" />
              <p className="text-sm text-[#64748B]">
                Loading quotation documents and analysis statuses...
              </p>
            </div>
          </Card>
        ) : (
          <>
            <AnalysisStats records={statsScope} />

            <AnalysisFilters
              selectedTenderId={selectedTenderId}
              statusFilter={statusFilter}
              searchQuery={searchQuery}
              tenders={tenders}
              resultCount={scopedRecords.length}
              onTenderChange={setSelectedTenderId}
              onStatusChange={setStatusFilter}
              onSearchChange={setSearchQuery}
              onClearFilters={handleClearFilters}
            />

            {scopedRecords.length === 0 ? (
              <EmptyState
                icon={FileSearch}
                title="No matching analysis records"
                description="Try clearing filters or selecting another tender with submitted quotations."
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleClearFilters}
                  >
                    Clear Filters
                  </Button>
                }
              />
            ) : (
              <AnalysisTable
                records={scopedRecords}
                quotationsById={quotationsById}
                busyQuotationId={busyQuotationId}
                onRunDemoAnalysis={(qid) => void runDemoAnalysis(qid)}
              />
            )}
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
