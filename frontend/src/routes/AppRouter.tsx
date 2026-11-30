import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ROUTES } from '../constants/routes'
import { WORKSPACE_MODULE_PAGES } from '../data/workspacePlaceholders'
import { ForgotPasswordPage } from '../pages/auth/ForgotPasswordPage'
import { LoginPage } from '../pages/auth/LoginPage'
import { RegisterPage } from '../pages/auth/RegisterPage'
import { AuditorDashboardPage } from '../pages/auditor/AuditorDashboardPage'
import { AIAnalysisPage } from '../pages/buyer/AIAnalysisPage'
import { AnalysisDetailsPage } from '../pages/buyer/AnalysisDetailsPage'
import { BuyerDashboardPage } from '../pages/buyer/BuyerDashboardPage'
import { CreateTenderPage } from '../pages/buyer/CreateTenderPage'
import { EditTenderPage } from '../pages/buyer/EditTenderPage'
import { EscrowDetailsPage } from '../pages/buyer/EscrowDetailsPage'
import { EvaluationResultsPage } from '../pages/buyer/EvaluationResultsPage'
import { MyTendersPage } from '../pages/buyer/MyTendersPage'
import { PaymentEscrowPage } from '../pages/buyer/PaymentEscrowPage'
import { QuotationComparisonPage } from '../pages/buyer/QuotationComparisonPage'
import { QuotationDetailsPage } from '../pages/buyer/QuotationDetailsPage'
import { QuotationsPage } from '../pages/buyer/QuotationsPage'
import { SupplierVerificationPage } from '../pages/buyer/SupplierVerificationPage'
import { TenderDetailsPage } from '../pages/buyer/TenderDetailsPage'
import { TenderEvaluationPage } from '../pages/buyer/TenderEvaluationPage'
import { VerificationDetailsPage } from '../pages/buyer/VerificationDetailsPage'
import { WorkspaceSectionPage } from '../pages/common/WorkspaceSectionPage'
import { LandingPage } from '../pages/public/LandingPage'
import { AwardedContractsPage } from '../pages/supplier/AwardedContractsPage'
import { BrowseTendersPage } from '../pages/supplier/BrowseTendersPage'
import { ContractDetailsPage } from '../pages/supplier/ContractDetailsPage'
import { EditQuotationPage } from '../pages/supplier/EditQuotationPage'
import { MyQuotationsPage } from '../pages/supplier/MyQuotationsPage'
import { PaymentDetailsPage } from '../pages/supplier/PaymentDetailsPage'
import { PaymentsPage } from '../pages/supplier/PaymentsPage'
import { SubmitQuotationPage } from '../pages/supplier/SubmitQuotationPage'
import { SupplierDashboardPage } from '../pages/supplier/SupplierDashboardPage'
import { SupplierProfilePage } from '../pages/supplier/SupplierProfilePage'
import { SupplierQuotationDetailsPage } from '../pages/supplier/SupplierQuotationDetailsPage'
import { SupplierTenderDetailsPage } from '../pages/supplier/SupplierTenderDetailsPage'
import { VerificationPage } from '../pages/supplier/VerificationPage'
import { RoleProtectedRoute } from './RoleProtectedRoute'

function ScrollToTopOnRouteChange() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return null
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <ScrollToTopOnRouteChange />
      <Routes>
        {/* Public Routes */}
        <Route path={ROUTES.HOME} element={<LandingPage />} />
        <Route path={ROUTES.LOGIN} element={<LoginPage />} />
        <Route path={ROUTES.REGISTER} element={<RegisterPage />} />
        <Route path={ROUTES.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />

        {/* Buyer Phase 4, 6 & 7 Routes */}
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

        {/* Supplier Phase 5 & 7 Routes */}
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

        {/* Auditor Dashboard */}
        <Route
          path={ROUTES.AUDITOR_DASHBOARD}
          element={
            <RoleProtectedRoute allowedRoles={['auditor']}>
              <AuditorDashboardPage />
            </RoleProtectedRoute>
          }
        />

        {/* Future-Phase Role-Protected Sidebar Sub-Routes */}
        {WORKSPACE_MODULE_PAGES.map((module) => (
          <Route
            key={module.path}
            path={module.path}
            element={
              <RoleProtectedRoute allowedRoles={[module.role]}>
                <WorkspaceSectionPage module={module} />
              </RoleProtectedRoute>
            }
          />
        ))}

        {/* Fallback */}
        <Route path="*" element={<Navigate to={ROUTES.HOME} replace />} />
      </Routes>
    </BrowserRouter>
  )
}
