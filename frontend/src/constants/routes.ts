import type { UserRole } from '../types/common'

export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  REGISTER: '/register',
  FORGOT_PASSWORD: '/forgot-password',
  ONBOARDING: '/onboarding',

  BUYER_DASHBOARD: '/buyer/dashboard',
  BUYER_TENDERS: '/buyer/tenders',
  BUYER_CREATE_TENDER: '/buyer/tenders/create',
  BUYER_TENDER_DETAILS: '/buyer/tenders/:id',
  BUYER_EDIT_TENDER: '/buyer/tenders/:id/edit',
  BUYER_QUOTATIONS: '/buyer/quotations',
  BUYER_QUOTATION_DETAILS: '/buyer/quotations/:id',
  BUYER_ANALYSIS: '/buyer/analysis',
  BUYER_ANALYSIS_DETAILS: '/buyer/analysis/:quotationId',
  BUYER_TENDER_COMPARISON: '/buyer/tenders/:id/comparison',
  BUYER_VERIFICATION: '/buyer/verification',
  BUYER_VERIFICATION_DETAILS: '/buyer/verification/:id',
  BUYER_EVALUATION: '/buyer/evaluation',
  BUYER_TENDER_EVALUATION: '/buyer/evaluation/:tenderId',
  BUYER_EVALUATION_RESULTS: '/buyer/evaluation/:tenderId/results',
  BUYER_ESCROW: '/buyer/escrow',
  BUYER_ESCROW_DETAILS: '/buyer/escrow/:id',
  BUYER_DELIVERIES: '/buyer/deliveries',
  BUYER_DELIVERY_DETAILS: '/buyer/deliveries/:id',
  BUYER_DELIVERY_INSPECTION: '/buyer/deliveries/:id/inspection',
  BUYER_AUDIT_RECORDS: '/buyer/audit-records',
  BUYER_SETTINGS: '/buyer/settings',

  SUPPLIER_DASHBOARD: '/supplier/dashboard',
  SUPPLIER_BROWSE_TENDERS: '/supplier/tenders',
  SUPPLIER_TENDER_DETAILS: '/supplier/tenders/:id',
  SUPPLIER_SUBMIT_QUOTATION: '/supplier/tenders/:id/quote',
  SUPPLIER_QUOTATIONS: '/supplier/quotations',
  SUPPLIER_QUOTATION_DETAILS: '/supplier/quotations/:id',
  SUPPLIER_EDIT_QUOTATION: '/supplier/quotations/:id/edit',
  SUPPLIER_PROFILE: '/supplier/profile',
  SUPPLIER_VERIFICATION: '/supplier/verification',
  SUPPLIER_CONTRACTS: '/supplier/contracts',
  SUPPLIER_CONTRACT_DETAILS: '/supplier/contracts/:id',
  SUPPLIER_DELIVERIES: '/supplier/deliveries',
  SUPPLIER_CREATE_DELIVERY: '/supplier/deliveries/create/:contractId',
  SUPPLIER_DELIVERY_DETAILS: '/supplier/deliveries/:id',
  SUPPLIER_PAYMENTS: '/supplier/payments',
  SUPPLIER_PAYMENT_DETAILS: '/supplier/payments/:id',
  SUPPLIER_SETTINGS: '/supplier/settings',

  AUDITOR_DASHBOARD: '/auditor/dashboard',
  AUDITOR_PROCUREMENT_RECORDS: '/auditor/procurement-records',
  AUDITOR_PROCUREMENT_DETAILS: '/auditor/procurement-records/:id',
  AUDITOR_VERIFICATION_RECORDS: '/auditor/verification-records',
  AUDITOR_ESCROW_TRANSACTIONS: '/auditor/escrow-transactions',
  AUDITOR_REPORTS: '/auditor/reports',
  AUDITOR_REPORT_DETAILS: '/auditor/reports/:id',
  AUDITOR_SETTINGS: '/auditor/settings',
} as const

export type AppRoutePath = (typeof ROUTES)[keyof typeof ROUTES]

export const ROLE_HOME_ROUTES: Record<UserRole, AppRoutePath> = {
  buyer: ROUTES.BUYER_DASHBOARD,
  supplier: ROUTES.SUPPLIER_DASHBOARD,
  auditor: ROUTES.AUDITOR_DASHBOARD,
}

export const ROLE_SETTINGS_ROUTES: Record<UserRole, AppRoutePath> = {
  buyer: ROUTES.BUYER_SETTINGS,
  supplier: ROUTES.SUPPLIER_SETTINGS,
  auditor: ROUTES.AUDITOR_SETTINGS,
}

export function getBuyerTenderDetailsRoute(id: string): string {
  return `/buyer/tenders/${encodeURIComponent(id)}`
}

export function getBuyerEditTenderRoute(id: string): string {
  return `/buyer/tenders/${encodeURIComponent(id)}/edit`
}

export function getBuyerQuotationDetailsRoute(id: string): string {
  return `/buyer/quotations/${encodeURIComponent(id)}`
}

export function getBuyerAnalysisDetailsRoute(quotationId: string): string {
  return `/buyer/analysis/${encodeURIComponent(quotationId)}`
}

export function getBuyerTenderComparisonRoute(tenderId: string): string {
  return `/buyer/tenders/${encodeURIComponent(tenderId)}/comparison`
}

export function getBuyerVerificationDetailsRoute(id: string): string {
  return `/buyer/verification/${encodeURIComponent(id)}`
}

export function getBuyerTenderEvaluationRoute(tenderId: string): string {
  return `/buyer/evaluation/${encodeURIComponent(tenderId)}`
}

export function getBuyerEvaluationResultsRoute(tenderId: string): string {
  return `/buyer/evaluation/${encodeURIComponent(tenderId)}/results`
}

export function getSupplierContractDetailsRoute(id: string): string {
  return `/supplier/contracts/${encodeURIComponent(id)}`
}

export function getSupplierTenderDetailsRoute(id: string): string {
  return `/supplier/tenders/${encodeURIComponent(id)}`
}

export function getSupplierSubmitQuotationRoute(id: string): string {
  return `/supplier/tenders/${encodeURIComponent(id)}/quote`
}

export function getSupplierQuotationDetailsRoute(id: string): string {
  return `/supplier/quotations/${encodeURIComponent(id)}`
}

export function getSupplierEditQuotationRoute(id: string): string {
  return `/supplier/quotations/${encodeURIComponent(id)}/edit`
}

export function getBuyerEscrowDetailsRoute(id: string): string {
  return `/buyer/escrow/${encodeURIComponent(id)}`
}

export function getSupplierPaymentDetailsRoute(id: string): string {
  return `/supplier/payments/${encodeURIComponent(id)}`
}

export function getBuyerDeliveryDetailsRoute(id: string): string {
  return `/buyer/deliveries/${encodeURIComponent(id)}`
}

export function getBuyerDeliveryInspectionRoute(id: string): string {
  return `/buyer/deliveries/${encodeURIComponent(id)}/inspection`
}

export function getSupplierCreateDeliveryRoute(contractId: string): string {
  return `/supplier/deliveries/create/${encodeURIComponent(contractId)}`
}

export function getSupplierDeliveryDetailsRoute(id: string): string {
  return `/supplier/deliveries/${encodeURIComponent(id)}`
}

export function getAuditorProcurementDetailsRoute(id: string): string {
  return `/auditor/procurement-records/${encodeURIComponent(id)}`
}

export function getAuditorReportDetailsRoute(id: string): string {
  return `/auditor/reports/${encodeURIComponent(id)}`
}
