import { THEME_COLORS } from '../constants/theme'
import type {
  QuotationLineItem,
  QuotationPricingSummary,
  QuotationSubmissionStatus,
} from '../types/quotation'
import type { SupplierProfile } from '../types/supplier'
import type { Tender } from '../types/tender'

export function calculateItemSubtotal(item: QuotationLineItem): number {
  const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0
  const price = Number.isFinite(item.unitPrice)
    ? Math.max(0, item.unitPrice)
    : 0
  return Math.round(qty * price)
}

export function calculateQuotationPricing(
  items: QuotationLineItem[],
  taxRatePercent: number,
  discountAmount: number,
): QuotationPricingSummary {
  const subtotal = items.reduce(
    (sum, item) => sum + calculateItemSubtotal(item),
    0,
  )
  const safeTaxRate = Number.isFinite(taxRatePercent)
    ? Math.max(0, taxRatePercent)
    : 0
  const safeDiscount = Number.isFinite(discountAmount)
    ? Math.max(0, discountAmount)
    : 0

  const taxAmount = Math.round((subtotal * safeTaxRate) / 100)
  const totalAmount = Math.max(0, subtotal + taxAmount - safeDiscount)

  return {
    subtotal,
    taxRatePercent: safeTaxRate,
    taxAmount,
    discountAmount: safeDiscount,
    totalAmount,
    currency: 'LKR',
  }
}

export function getDeadlineRemainingInfo(deadlineIso: string): {
  isExpired: boolean
  isClosingSoon: boolean
  label: string
  daysLeft: number
} {
  const targetMs = new Date(deadlineIso).getTime()
  if (Number.isNaN(targetMs)) {
    return {
      isExpired: false,
      isClosingSoon: false,
      label: 'Deadline scheduled',
      daysLeft: 0,
    }
  }

  const diffMs = targetMs - Date.now()
  if (diffMs <= 0) {
    return {
      isExpired: true,
      isClosingSoon: false,
      label: 'Deadline passed',
      daysLeft: 0,
    }
  }

  const hoursLeft = Math.ceil(diffMs / (1000 * 60 * 60))
  const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24))

  if (hoursLeft <= 48) {
    return {
      isExpired: false,
      isClosingSoon: true,
      label: hoursLeft <= 24 ? `${hoursLeft}h remaining` : `${daysLeft} days left`,
      daysLeft,
    }
  }

  return {
    isExpired: false,
    isClosingSoon: daysLeft <= 7,
    label: `${daysLeft} days left`,
    daysLeft,
  }
}

export interface SupplierDashboardMetrics {
  availableTenders: number
  submittedQuotations: number
  draftQuotations: number
  awardedContracts: number
  pendingVerification: number
  pendingPayments: number
}

export function computeSupplierDashboardMetrics(
  availableTenders: Tender[],
  quotations: QuotationRecordLite[],
): SupplierDashboardMetrics {
  const draftQuotations = quotations.filter((q) => q.status === 'Draft').length
  const submittedQuotations = quotations.filter(
    (q) => q.status !== 'Draft' && q.status !== 'Withdrawn',
  ).length
  const awardedContracts = quotations.filter(
    (q) => q.status === 'Awarded',
  ).length
  const pendingVerification = quotations.filter(
    (q) =>
      q.status !== 'Draft' &&
      q.status !== 'Withdrawn' &&
      q.verificationStatus === 'Pending Midnight Proof',
  ).length
  const pendingPayments = quotations.filter(
    (q) => q.status === 'Awarded' && !q.progress.paymentSettlement,
  ).length

  return {
    availableTenders: availableTenders.length,
    submittedQuotations,
    draftQuotations,
    awardedContracts,
    pendingVerification,
    pendingPayments,
  }
}

interface QuotationRecordLite {
  status: QuotationSubmissionStatus
  verificationStatus: string
  submittedAt: string
  createdAt: string
  progress: {
    paymentSettlement: boolean
  }
}

export interface SupplierMonthlyPoint {
  month: string
  submissions: number
}

export function buildSupplierMonthlySubmissions(
  quotations: QuotationRecordLite[],
): SupplierMonthlyPoint[] {
  const buckets = new Map<string, { label: string; submissions: number }>()

  for (const quotation of quotations) {
    const sourceDate = quotation.submittedAt || quotation.createdAt
    const date = new Date(sourceDate)
    if (Number.isNaN(date.getTime()) || quotation.status === 'Draft') {
      continue
    }
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    const label = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      year: '2-digit',
    }).format(date)
    const entry = buckets.get(key) ?? { label, submissions: 0 }
    entry.submissions += 1
    buckets.set(key, entry)
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, val]) => ({
      month: val.label,
      submissions: val.submissions,
    }))
}

export interface SupplierStatusDistributionPoint {
  status: string
  count: number
  color: string
}

const SUPPLIER_STATUS_COLORS: Record<string, string> = {
  Draft: '#94A3B8',
  Submitted: THEME_COLORS.accentBlue,
  Sealed: THEME_COLORS.primaryNavy,
  'Under Review': '#6366F1',
  'Awaiting Review': '#0EA5E9',
  'Verification Pending': '#F59E0B',
  Qualified: THEME_COLORS.primaryEmerald,
  Awarded: THEME_COLORS.darkEmerald,
  Disqualified: '#EF4444',
  'Not Selected': '#64748B',
  Withdrawn: '#DC2626',
}

export function buildSupplierStatusDistribution(
  quotations: QuotationRecordLite[],
): SupplierStatusDistributionPoint[] {
  const counts = new Map<string, number>()
  for (const quotation of quotations) {
    counts.set(quotation.status, (counts.get(quotation.status) ?? 0) + 1)
  }
  return Array.from(counts.entries()).map(([status, count]) => ({
    status,
    count,
    color: SUPPLIER_STATUS_COLORS[status] ?? THEME_COLORS.secondaryText,
  }))
}

export function buildAwardedVsUnsuccessfulData(
  quotations: QuotationRecordLite[],
): Array<{ outcome: string; count: number; color: string }> {
  const awarded = quotations.filter((q) => q.status === 'Awarded').length
  const unsuccessful = quotations.filter((q) =>
    ['Not Selected', 'Disqualified', 'Withdrawn'].includes(q.status),
  ).length
  const inProgress = quotations.filter((q) =>
    [
      'Submitted',
      'Sealed',
      'Under Review',
      'Awaiting Review',
      'Verification Pending',
      'Qualified',
    ].includes(q.status),
  ).length

  return [
    { outcome: 'Awarded', count: awarded, color: THEME_COLORS.primaryEmerald },
    { outcome: 'In Progress', count: inProgress, color: THEME_COLORS.accentBlue },
    { outcome: 'Unsuccessful / Withdrawn', count: unsuccessful, color: '#94A3B8' },
  ].filter((item) => item.count > 0)
}

export function computeProfileCompletionPercent(
  profile: SupplierProfile,
): number {
  const checks = [
    Boolean(profile.organizationName.trim()),
    Boolean(profile.businessCategory),
    Boolean(profile.registrationNumber.trim()),
    Boolean(profile.address.trim()),
    Boolean(profile.country.trim()),
    Boolean(profile.contactPerson.trim()),
    Boolean(profile.contactEmail.trim()),
    Boolean(profile.contactPhone.trim()),
    profile.yearsExperience > 0,
    profile.productCategories.length > 0,
    profile.credentials.length > 0,
  ]
  const completed = checks.filter(Boolean).length
  return Math.round((completed / checks.length) * 100)
}
