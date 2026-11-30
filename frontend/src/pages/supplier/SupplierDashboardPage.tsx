import { AlertCircle } from 'lucide-react'
import { DashboardLayout } from '../../components/layout'
import { QuotationActivityChart } from '../../components/supplier/dashboard/QuotationActivityChart'
import { RecentQuotations } from '../../components/supplier/dashboard/RecentQuotations'
import { RecommendedTenders } from '../../components/supplier/dashboard/RecommendedTenders'
import { SupplierQuickActions } from '../../components/supplier/dashboard/SupplierQuickActions'
import { SupplierStats } from '../../components/supplier/dashboard/SupplierStats'
import { SupplierWelcome } from '../../components/supplier/dashboard/SupplierWelcome'
import { Card, Spinner } from '../../components/ui'
import { ROUTES } from '../../constants/routes'
import { useSupplierDashboard } from '../../hooks/useSupplierDashboard'
import { computeSupplierDashboardMetrics } from '../../utils/quotationCalculations'

export function SupplierDashboardPage() {
  const {
    availableTenders,
    quotations,
    profile,
    isLoading,
    error,
  } = useSupplierDashboard()

  const metrics = computeSupplierDashboardMetrics(availableTenders, quotations)

  return (
    <DashboardLayout
      title="Supplier Dashboard"
      breadcrumbs={[
        { label: 'Supplier Portal', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'Dashboard' },
      ]}
    >
      <div className="space-y-6">
        <SupplierWelcome />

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
              <Spinner size="lg" label="Loading supplier workspace" />
              <p className="text-sm font-medium text-[#64748B]">
                Loading open tenders and supplier quotation records...
              </p>
            </div>
          </Card>
        ) : (
          <>
            <SupplierStats metrics={metrics} />

            <QuotationActivityChart quotations={quotations} />

            <RecommendedTenders
              tenders={availableTenders}
              preferredCategories={profile?.productCategories ?? ['IT Equipment']}
            />

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <RecentQuotations quotations={quotations} />
              </div>
              <div className="lg:col-span-5">
                <SupplierQuickActions />
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  )
}
