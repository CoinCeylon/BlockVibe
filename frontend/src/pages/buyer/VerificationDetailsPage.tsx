import { ArrowLeft, Lock, ShieldCheck, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { DashboardLayout } from '../../components/layout'
import { Badge, Button, Card, EmptyState, Spinner } from '../../components/ui'
import { ProofResultCard } from '../../components/verification/ProofResultCard'
import { QuotationIntegrityPanel } from '../../components/verification/QuotationIntegrityPanel'
import {
  getBuyerAnalysisDetailsRoute,
  getBuyerTenderEvaluationRoute,
  ROUTES,
} from '../../constants/routes'
import { aiService } from '../../services/aiService'
import { isIntegrationMode } from '../../config/featureFlags'
import { getQuotationById } from '../../services/quotationService'
import { closeTenderForDemoEvaluation, getTenderById } from '../../services/tenderService'
import { verificationService } from '../../services/verificationService'
import type { DocumentAnalysisRecord } from '../../types/analysis'
import type { QuotationRecord } from '../../types/quotation'
import type { Tender } from '../../types/tender'
import type {
  QuotationIntegrityRecord,
  QuotationSnapshotValues,
  VerificationRequirementRecord,
} from '../../types/verification'
import { evaluateAggregateVerificationStatus } from '../../utils/eligibilityMatcher'

export function VerificationDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const integrationMode = isIntegrationMode()
  const [quotation, setQuotation] = useState<QuotationRecord | null>(null)
  const [tender, setTender] = useState<Tender | null>(null)
  const [requirements, setRequirements] = useState<
    VerificationRequirementRecord[]
  >([])
  const [integrity, setIntegrity] = useState<QuotationIntegrityRecord | null>(
    null,
  )
  const [analysis, setAnalysis] = useState<DocumentAnalysisRecord | null>(null)
  const [isLoading, setIsLoading] = useState(!integrationMode && Boolean(id))
  const [isMutating, setIsMutating] = useState(false)

  const loadData = useCallback(async () => {
    if (integrationMode || !id) return
    setIsLoading(true)
    try {
      const quote = await getQuotationById(id)
      setQuotation(quote)
      if (!quote) return

      const [linkedTender, verRes, integRes, aiRes] = await Promise.all([
        getTenderById(quote.tenderId),
        verificationService.getVerificationRequirements({ quotationId: id }),
        verificationService.getQuotationCommitment(id),
        aiService.getAnalysisByQuotationId(id),
      ])
      setTender(linkedTender)
      setRequirements(verRes.data)
      setIntegrity(integRes.data)
      setAnalysis(aiRes.data)
    } finally {
      setIsLoading(false)
    }
  }, [id, integrationMode])

  useEffect(() => {
    if (integrationMode || !id) return
    let active = true
    getQuotationById(id)
      .then(async (quote) => {
        if (!active) return
        setQuotation(quote)
        if (!quote) return

        const [linkedTender, verRes, integRes, aiRes] = await Promise.all([
          getTenderById(quote.tenderId),
          verificationService.getVerificationRequirements({ quotationId: id }),
          verificationService.getQuotationCommitment(id),
          aiService.getAnalysisByQuotationId(id),
        ])
        if (!active) return
        setTender(linkedTender)
        setRequirements(verRes.data)
        setIntegrity(integRes.data)
        setAnalysis(aiRes.data)
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [id, integrationMode])

  const isPreDeadline = Boolean(
    quotation?.isSealedPreDeadline || tender?.status === 'Open',
  )

  const handleVerifyIntegrity = async () => {
    if (integrationMode || !id) return
    setIsMutating(true)
    try {
      const res = await verificationService.verifyQuotationIntegrity(id)
      setIntegrity(res.data)
    } finally {
      setIsMutating(false)
    }
  }

  const handleSimulateTamper = async (modified: QuotationSnapshotValues) => {
    if (integrationMode || !id) return
    setIsMutating(true)
    try {
      const res = await verificationService.simulateTamperingDemo(
        id,
        modified,
      )
      setIntegrity(res.data)
    } finally {
      setIsMutating(false)
    }
  }

  const handleResetDemo = async () => {
    if (integrationMode || !id) return
    setIsMutating(true)
    try {
      const res = await verificationService.resetTamperingDemo(id)
      setIntegrity(res.data)
    } finally {
      setIsMutating(false)
    }
  }

  const handleCloseDemoDeadline = async () => {
    if (integrationMode || !tender) return
    setIsMutating(true)
    try {
      await closeTenderForDemoEvaluation(tender.id)
      await loadData()
    } finally {
      setIsMutating(false)
    }
  }

  const aggregate = evaluateAggregateVerificationStatus(requirements)

  return (
    <DashboardLayout
      title={
        quotation
          ? isPreDeadline
            ? `Sealed Submission · ${quotation.submissionReference}`
            : `Verification Details · ${quotation.quotationReference}`
          : 'Verification Details'
      }
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'Supplier Verification', href: ROUTES.BUYER_VERIFICATION },
        {
          label: isPreDeadline
            ? quotation?.submissionReference ?? 'Sealed'
            : quotation?.quotationReference ?? 'Details',
        },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to={ROUTES.BUYER_VERIFICATION}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Back to Verification
            </Button>
          </Link>
          {tender && (
            <Link to={getBuyerTenderEvaluationRoute(tender.id)}>
              <Button variant="secondary" size="sm">
                Tender Evaluation
              </Button>
            </Link>
          )}
        </div>
      }
    >
      {isLoading ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Spinner size="lg" label="Loading verification details" />
            <p className="text-sm text-[#64748B]">
              Loading verification and integrity records...
            </p>
          </div>
        </Card>
      ) : !quotation || !tender ? (
        <EmptyState
          icon={ShieldCheck}
          title="Verification record not found"
          description="The requested quotation verification record was not found."
          action={
            <Link to={ROUTES.BUYER_VERIFICATION}>
              <Button variant="primary" size="sm">
                Return to Verification Dashboard
              </Button>
            </Link>
          }
        />
      ) : isPreDeadline ? (
        <Card variant="dark" padding="lg">
          <div className="flex flex-col items-center py-6 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-[#10B981]">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>
            <Badge variant="darkSurface" size="md">
              Pre-Deadline Confidentiality Lock
            </Badge>
            <h2 className="mt-3 text-xl font-bold text-white">
              Submission {quotation.submissionReference} Is Sealed Until{' '}
              {tender.reference} Closes
            </h2>
            <p className="mt-2 max-w-xl text-sm text-slate-300">
              Supplier identity, quotation pricing and verification attributes
              remain withheld before the deadline.
            </p>
            <Button
              variant="primary"
              size="md"
              className="mt-6"
              isLoading={isMutating}
              onClick={() => void handleCloseDemoDeadline()}
            >
              Demo: Simulate Deadline Close for {tender.reference}
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Clear Separation of Verification & Review Processes */}
          <Card variant="default" padding="md">
            <h2 className="text-base font-bold text-[#0F172A]">
              Process Separation Overview ({quotation.supplierInfo.organizationName})
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              AI extraction review, deterministic commercial rules, Midnight
              credential proofs and final tender qualification are separate
              controls.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                <p className="text-[#64748B]">1. AI Document Review</p>
                <p className="mt-1 font-semibold text-[#0F172A]">
                  {analysis?.status ?? 'Not Analyzed'}
                </p>
                <Link
                  to={getBuyerAnalysisDetailsRoute(quotation.id)}
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Inspect AI Review
                </Link>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                <p className="text-[#64748B]">2. Commercial Rule Matching</p>
                <p className="mt-1 font-semibold text-[#0F172A]">
                  Evaluated deterministically in Evaluation Engine
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                <p className="text-[#64748B]">
                  3. Cryptographic Credential Verification
                </p>
                <p className="mt-1 font-semibold text-[#0F172A]">
                  {aggregate.summaryLabel}
                </p>
              </div>
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                <p className="text-[#64748B]">4. Quotation Integrity</p>
                <p className="mt-1 font-semibold text-[#0F172A]">
                  {integrity?.integrityStatus ?? 'Unchecked'}
                </p>
              </div>
            </div>
          </Card>

          {integrity && (
            <QuotationIntegrityPanel
              integrity={integrity}
              isBusy={isMutating}
              onVerifyIntegrity={handleVerifyIntegrity}
              onSimulateTamper={handleSimulateTamper}
              onResetDemo={handleResetDemo}
            />
          )}

          <div className="space-y-4">
            <h2 className="text-base font-bold text-[#0F172A]">
              Credential &amp; Requirement Verification Results
            </h2>
            {requirements.map((req) => (
              <ProofResultCard key={req.id} requirement={req} />
            ))}
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}
