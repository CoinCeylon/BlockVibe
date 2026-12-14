import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Spinner } from '../components/ui/Spinner'
import { ROLE_HOME_ROUTES, ROUTES } from '../constants/routes'
import { useAuth } from '../hooks/useAuth'
import { NotFoundPage } from '../pages/common/NotFoundPage'
import { LandingPage } from '../pages/public/LandingPage'
import { ProtectedRoute } from './ProtectedRoute'
import { RoleProtectedRoute } from './RoleProtectedRoute'

// Lazy-loaded Auth routes
const LoginPage = lazy(() =>
  import('../pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const RegisterPage = lazy(() =>
  import('../pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })),
)
const ForgotPasswordPage = lazy(() =>
  import('../pages/auth/ForgotPasswordPage').then((m) => ({
    default: m.ForgotPasswordPage,
  })),
)
const OnboardingPage = lazy(() =>
  import('../pages/auth/OnboardingPage').then((m) => ({
    default: m.OnboardingPage,
  })),
)

// Lazy-loaded Buyer routes
const BuyerDashboardPage = lazy(() =>
  import('../pages/buyer/BuyerDashboardPage').then((m) => ({
    default: m.BuyerDashboardPage,
  })),
)
const MyTendersPage = lazy(() =>
  import('../pages/buyer/MyTendersPage').then((m) => ({ default: m.MyTendersPage })),
)
const CreateTenderPage = lazy(() =>
  import('../pages/buyer/CreateTenderPage').then((m) => ({
    default: m.CreateTenderPage,
  })),
)
const TenderDetailsPage = lazy(() =>
  import('../pages/buyer/TenderDetailsPage').then((m) => ({
    default: m.TenderDetailsPage,
  })),
)
const EditTenderPage = lazy(() =>
  import('../pages/buyer/EditTenderPage').then((m) => ({
    default: m.EditTenderPage,
  })),
)
const QuotationsPage = lazy(() =>
  import('../pages/buyer/QuotationsPage').then((m) => ({
    default: m.QuotationsPage,
  })),
)
const QuotationDetailsPage = lazy(() =>
  import('../pages/buyer/QuotationDetailsPage').then((m) => ({
    default: m.QuotationDetailsPage,
  })),
)
const AIAnalysisPage = lazy(() =>
  import('../pages/buyer/AIAnalysisPage').then((m) => ({
    default: m.AIAnalysisPage,
  })),
)
const AnalysisDetailsPage = lazy(() =>
  import('../pages/buyer/AnalysisDetailsPage').then((m) => ({
    default: m.AnalysisDetailsPage,
  })),
)
const QuotationComparisonPage = lazy(() =>
  import('../pages/buyer/QuotationComparisonPage').then((m) => ({
    default: m.QuotationComparisonPage,
  })),
)
const SupplierVerificationPage = lazy(() =>
  import('../pages/buyer/SupplierVerificationPage').then((m) => ({
    default: m.SupplierVerificationPage,
  })),
)
const VerificationDetailsPage = lazy(() =>
  import('../pages/buyer/VerificationDetailsPage').then((m) => ({
    default: m.VerificationDetailsPage,
  })),
)
const TenderEvaluationPage = lazy(() =>
  import('../pages/buyer/TenderEvaluationPage').then((m) => ({
    default: m.TenderEvaluationPage,
  })),
)
const EvaluationResultsPage = lazy(() =>
  import('../pages/buyer/EvaluationResultsPage').then((m) => ({
    default: m.EvaluationResultsPage,
  })),
)
const PaymentEscrowPage = lazy(() =>
  import('../pages/buyer/PaymentEscrowPage').then((m) => ({
    default: m.PaymentEscrowPage,
  })),
)
const EscrowDetailsPage = lazy(() =>
  import('../pages/buyer/EscrowDetailsPage').then((m) => ({
    default: m.EscrowDetailsPage,
  })),
)
const BuyerDeliveriesPage = lazy(() =>
  import('../pages/buyer/DeliveriesPage').then((m) => ({
    default: m.DeliveriesPage,
  })),
)
const BuyerDeliveryDetailsPage = lazy(() =>
  import('../pages/buyer/DeliveryDetailsPage').then((m) => ({
    default: m.DeliveryDetailsPage,
  })),
)
const DeliveryInspectionPage = lazy(() =>
  import('../pages/buyer/DeliveryInspectionPage').then((m) => ({
    default: m.DeliveryInspectionPage,
  })),
)
const AuditRecordsPage = lazy(() =>
  import('../pages/buyer/AuditRecordsPage').then((m) => ({
    default: m.AuditRecordsPage,
  })),
)

// Lazy-loaded Supplier routes
const SupplierDashboardPage = lazy(() =>
  import('../pages/supplier/SupplierDashboardPage').then((m) => ({
    default: m.SupplierDashboardPage,
  })),
)
const BrowseTendersPage = lazy(() =>
  import('../pages/supplier/BrowseTendersPage').then((m) => ({
    default: m.BrowseTendersPage,
  })),
)
const SupplierTenderDetailsPage = lazy(() =>
  import('../pages/supplier/SupplierTenderDetailsPage').then((m) => ({
    default: m.SupplierTenderDetailsPage,
  })),
)
const SubmitQuotationPage = lazy(() =>
  import('../pages/supplier/SubmitQuotationPage').then((m) => ({
    default: m.SubmitQuotationPage,
  })),
)
const MyQuotationsPage = lazy(() =>
  import('../pages/supplier/MyQuotationsPage').then((m) => ({
    default: m.MyQuotationsPage,
  })),
)
const SupplierQuotationDetailsPage = lazy(() =>
  import('../pages/supplier/SupplierQuotationDetailsPage').then((m) => ({
    default: m.SupplierQuotationDetailsPage,
  })),
)
const EditQuotationPage = lazy(() =>
  import('../pages/supplier/EditQuotationPage').then((m) => ({
    default: m.EditQuotationPage,
  })),
)
const SupplierProfilePage = lazy(() =>
  import('../pages/supplier/SupplierProfilePage').then((m) => ({
    default: m.SupplierProfilePage,
  })),
)
const VerificationPage = lazy(() =>
  import('../pages/supplier/VerificationPage').then((m) => ({
    default: m.VerificationPage,
  })),
)
const AwardedContractsPage = lazy(() =>
  import('../pages/supplier/AwardedContractsPage').then((m) => ({
    default: m.AwardedContractsPage,
  })),
)
const ContractDetailsPage = lazy(() =>
  import('../pages/supplier/ContractDetailsPage').then((m) => ({
    default: m.ContractDetailsPage,
  })),
)
const SupplierDeliveriesPage = lazy(() =>
  import('../pages/supplier/DeliveriesPage').then((m) => ({
    default: m.DeliveriesPage,
  })),
)
const CreateDeliveryPage = lazy(() =>
  import('../pages/supplier/CreateDeliveryPage').then((m) => ({
    default: m.CreateDeliveryPage,
  })),
)
const SupplierDeliveryDetailsPage = lazy(() =>
  import('../pages/supplier/DeliveryDetailsPage').then((m) => ({
    default: m.DeliveryDetailsPage,
  })),
)
const PaymentsPage = lazy(() =>
  import('../pages/supplier/PaymentsPage').then((m) => ({
    default: m.PaymentsPage,
  })),
)
const PaymentDetailsPage = lazy(() =>
  import('../pages/supplier/PaymentDetailsPage').then((m) => ({
    default: m.PaymentDetailsPage,
  })),
)

// Lazy-loaded Auditor routes
const AuditorDashboardPage = lazy(() =>
  import('../pages/auditor/AuditorDashboardPage').then((m) => ({
    default: m.AuditorDashboardPage,
  })),
)
const ProcurementRecordsPage = lazy(() =>
  import('../pages/auditor/ProcurementRecordsPage').then((m) => ({
    default: m.ProcurementRecordsPage,
  })),
)
const ProcurementAuditDetailsPage = lazy(() =>
  import('../pages/auditor/ProcurementAuditDetailsPage').then((m) => ({
    default: m.ProcurementAuditDetailsPage,
  })),
)
const VerificationRecordsPage = lazy(() =>
  import('../pages/auditor/VerificationRecordsPage').then((m) => ({
    default: m.VerificationRecordsPage,
  })),
)
const EscrowTransactionsPage = lazy(() =>
  import('../pages/auditor/EscrowTransactionsPage').then((m) => ({
    default: m.EscrowTransactionsPage,
  })),
)
const AuditReportsPage = lazy(() =>
  import('../pages/auditor/AuditReportsPage').then((m) => ({
    default: m.AuditReportsPage,
  })),
)
const AuditReportDetailsPage = lazy(() =>
  import('../pages/auditor/AuditReportDetailsPage').then((m) => ({
    default: m.AuditReportDetailsPage,
  })),
)
const BuyerSettingsPage = lazy(() =>
  import('../pages/buyer/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  })),
)
const SupplierSettingsPage = lazy(() =>
  import('../pages/supplier/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  })),
)
const AuditorSettingsPage = lazy(() =>
  import('../pages/auditor/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  })),
)

function getTitleForPath(pathname: string): string {
  if (pathname === ROUTES.HOME) {
    return 'FairTender — Private Quotations. Verifiable Decisions. Secure Payments.'
  }
  if (pathname.startsWith('/buyer/')) return 'FairTender — Buyer Portal'
  if (pathname.startsWith('/supplier/')) return 'FairTender — Supplier Portal'
  if (pathname.startsWith('/auditor/')) return 'FairTender — Auditor Portal'
  if (pathname === ROUTES.LOGIN) return 'FairTender — Sign In'
  if (pathname === ROUTES.REGISTER) return 'FairTender — Register'
  if (pathname === ROUTES.FORGOT_PASSWORD) return 'FairTender — Reset Password'
  if (pathname === ROUTES.ONBOARDING) return 'FairTender — Organization Onboarding'
  return 'FairTender'
}

function OnboardingGate() {
  const { user, onboardingRequired } = useAuth()
  if (user && !onboardingRequired) {
    return <Navigate to={ROLE_HOME_ROUTES[user.role]} replace />
  }
  return <OnboardingPage />
}

function RouteChangeEffects() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = getTitleForPath(pathname)
  }, [pathname])

  return null
}

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-label="Loading workspace page"
      className="flex min-h-screen items-center justify-center bg-[#F8FAFC]"
    >
      <div className="flex flex-col items-center gap-3 text-xs text-[#64748B]">
        <Spinner />
        <span>Loading FairTender module...</span>
      </div>
    </div>
  )
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <RouteChangeEffects />
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          {/* Public Routes */}
          <Route path={ROUTES.HOME} element={<LandingPage />} />
          <Route path={ROUTES.LOGIN} element={<LoginPage />} />
          <Route path={ROUTES.REGISTER} element={<RegisterPage />} />
          <Route path={ROUTES.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />
          <Route
            path={ROUTES.ONBOARDING}
            element={
              <ProtectedRoute allowOnboardingPending>
                <OnboardingGate />
              </ProtectedRoute>
            }
          />

          {/* Buyer Routes */}
          <Route
            path={ROUTES.BUYER_DASHBOARD}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <BuyerDashboardPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_TENDERS}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <MyTendersPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_CREATE_TENDER}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <CreateTenderPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_TENDER_DETAILS}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <TenderDetailsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_EDIT_TENDER}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <EditTenderPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_QUOTATIONS}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <QuotationsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_QUOTATION_DETAILS}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <QuotationDetailsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_ANALYSIS}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <AIAnalysisPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_ANALYSIS_DETAILS}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <AnalysisDetailsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_TENDER_COMPARISON}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <QuotationComparisonPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_VERIFICATION}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <SupplierVerificationPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_VERIFICATION_DETAILS}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <VerificationDetailsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_EVALUATION}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <TenderEvaluationPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_TENDER_EVALUATION}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <TenderEvaluationPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_EVALUATION_RESULTS}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <EvaluationResultsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_ESCROW}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <PaymentEscrowPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_ESCROW_DETAILS}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <EscrowDetailsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_DELIVERIES}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <BuyerDeliveriesPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_DELIVERY_DETAILS}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <BuyerDeliveryDetailsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_DELIVERY_INSPECTION}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <DeliveryInspectionPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.BUYER_AUDIT_RECORDS}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <AuditRecordsPage />
              </RoleProtectedRoute>
            }
          />

          {/* Supplier Routes */}
          <Route
            path={ROUTES.SUPPLIER_DASHBOARD}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <SupplierDashboardPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_BROWSE_TENDERS}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <BrowseTendersPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_TENDER_DETAILS}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <SupplierTenderDetailsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_SUBMIT_QUOTATION}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <SubmitQuotationPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_QUOTATIONS}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <MyQuotationsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_QUOTATION_DETAILS}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <SupplierQuotationDetailsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_EDIT_QUOTATION}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <EditQuotationPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_PROFILE}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <SupplierProfilePage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_VERIFICATION}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <VerificationPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_CONTRACTS}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <AwardedContractsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_CONTRACT_DETAILS}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <ContractDetailsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_DELIVERIES}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <SupplierDeliveriesPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_CREATE_DELIVERY}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <CreateDeliveryPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_DELIVERY_DETAILS}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <SupplierDeliveryDetailsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_PAYMENTS}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <PaymentsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_PAYMENT_DETAILS}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <PaymentDetailsPage />
              </RoleProtectedRoute>
            }
          />

          {/* Auditor Oversight Routes */}
          <Route
            path={ROUTES.AUDITOR_DASHBOARD}
            element={
              <RoleProtectedRoute allowedRoles={['auditor']}>
                <AuditorDashboardPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.AUDITOR_PROCUREMENT_RECORDS}
            element={
              <RoleProtectedRoute allowedRoles={['auditor']}>
                <ProcurementRecordsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.AUDITOR_PROCUREMENT_DETAILS}
            element={
              <RoleProtectedRoute allowedRoles={['auditor']}>
                <ProcurementAuditDetailsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.AUDITOR_VERIFICATION_RECORDS}
            element={
              <RoleProtectedRoute allowedRoles={['auditor']}>
                <VerificationRecordsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.AUDITOR_ESCROW_TRANSACTIONS}
            element={
              <RoleProtectedRoute allowedRoles={['auditor']}>
                <EscrowTransactionsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.AUDITOR_REPORTS}
            element={
              <RoleProtectedRoute allowedRoles={['auditor']}>
                <AuditReportsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.AUDITOR_REPORT_DETAILS}
            element={
              <RoleProtectedRoute allowedRoles={['auditor']}>
                <AuditReportDetailsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path="/auditor/procurement"
            element={<Navigate to={ROUTES.AUDITOR_PROCUREMENT_RECORDS} replace />}
          />
          <Route
            path="/auditor/verification"
            element={<Navigate to={ROUTES.AUDITOR_VERIFICATION_RECORDS} replace />}
          />
          <Route
            path="/auditor/transactions"
            element={<Navigate to={ROUTES.AUDITOR_ESCROW_TRANSACTIONS} replace />}
          />

          {/* Settings Routes */}
          <Route
            path={ROUTES.BUYER_SETTINGS}
            element={
              <RoleProtectedRoute allowedRoles={['buyer']}>
                <BuyerSettingsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.SUPPLIER_SETTINGS}
            element={
              <RoleProtectedRoute allowedRoles={['supplier']}>
                <SupplierSettingsPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path={ROUTES.AUDITOR_SETTINGS}
            element={
              <RoleProtectedRoute allowedRoles={['auditor']}>
                <AuditorSettingsPage />
              </RoleProtectedRoute>
            }
          />

          {/* 404 Page */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
