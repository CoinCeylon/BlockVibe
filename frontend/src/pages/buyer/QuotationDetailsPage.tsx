import { ArrowLeft, FileSpreadsheet, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { SealedQuotationCard } from '../../components/buyer/quotations/SealedQuotationCard'
import { DashboardLayout } from '../../components/layout'
import { Button, Card, EmptyState, Spinner } from '../../components/ui'
import {
  getBuyerAnalysisDetailsRoute,
  getBuyerTenderDetailsRoute,
  ROUTES,
} from '../../constants/routes'
import { getQuotationById } from '../../services/quotationService'
import type { QuotationRecord } from '../../types/quotation'

export function QuotationDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const [quotation, setQuotation] = useState<QuotationRecord | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let active = true
    const load = async () => {
      if (!id) {
        setIsLoading(false)
        return
      }
      setIsLoading(true)
      try {
        const result = await getQuotationById(id)
        if (active) {
          setQuotation(result)
        }
      } finally {
        if (active) {
          setIsLoading(false)
        }
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [id])

  return (
    <DashboardLayout
      title={
        quotation
          ? `Submission ${quotation.submissionReference}`
          : 'Quotation Details'
      }
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'Quotations', href: ROUTES.BUYER_QUOTATIONS },
        { label: quotation?.submissionReference ?? 'Details' },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to={ROUTES.BUYER_QUOTATIONS}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Back to Quotations
            </Button>
          </Link>
          {quotation && (
            <>
              <Link to={getBuyerAnalysisDetailsRoute(quotation.id)}>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
                >
                  AI Document Review
                </Button>
              </Link>
              <Link to={getBuyerTenderDetailsRoute(quotation.tenderId)}>
                <Button variant="secondary" size="sm">
                  View Linked Tender ({quotation.tenderReference})
                </Button>
              </Link>
            </>
          )}
        </div>
      }
    >
      {isLoading ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Spinner size="lg" label="Loading quotation record" />
            <p className="text-sm text-[#64748B]">
              Loading submission details...
            </p>
          </div>
        </Card>
      ) : !quotation ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="Quotation record not found"
          description="The requested submission reference was not found in the mock procurement store."
          action={
            <Link to={ROUTES.BUYER_QUOTATIONS}>
              <Button variant="primary" size="sm">
                Return to Quotations
              </Button>
            </Link>
          }
        />
      ) : (
        <SealedQuotationCard quotation={quotation} />
      )}
    </DashboardLayout>
  )
}
