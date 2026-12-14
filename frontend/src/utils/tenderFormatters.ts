import { THEME_COLORS } from '../constants/theme'
import type { TenderStatus } from '../types/procurement'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'

export function formatLkr(amount: number): string {
  return `LKR ${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(amount)}`
}

export function formatDateShort(dateValue: string): string {
  if (!dateValue) {
    return 'Not set'
  }
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) {
    return dateValue
  }
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

export function formatDateTime(dateValue: string): string {
  if (!dateValue) {
    return 'Not set'
  }
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) {
    return dateValue
  }
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export interface BuyerDashboardMetrics {
  totalTenders: number
  activeTenders: number
  draftTenders: number
  totalQuotationsReceived: number
  completedTenders: number
  pendingEvaluations: number
}

export function computeBuyerDashboardMetrics(
  tenders: Tender[],
  quotations: QuotationRecord[],
): BuyerDashboardMetrics {
  const totalTenders = tenders.length
  const activeTenders = tenders.filter((t) =>
    ['Open', 'Closed', 'Under Evaluation'].includes(t.status),
  ).length
  const draftTenders = tenders.filter((t) => t.status === 'Draft').length
  const completedTenders = tenders.filter(
    (t) => t.status === 'Completed',
  ).length
  const pendingEvaluations = tenders.filter(
    (t) => t.status === 'Under Evaluation' || t.status === 'Closed',
  ).length

  const totalQuotationsReceived =
    quotations.length > 0
      ? quotations.filter((q) => q.status !== 'Withdrawn').length
      : tenders.reduce((sum, t) => sum + (t.quotationCount ?? 0), 0)

  return {
    totalTenders,
    activeTenders,
    draftTenders,
    totalQuotationsReceived,
    completedTenders,
    pendingEvaluations,
  }
}

export interface MonthlyActivityPoint {
  month: string
  created: number
  published: number
}

export function buildMonthlyActivityData(
  tenders: Tender[],
): MonthlyActivityPoint[] {
  const monthBuckets = new Map<string, { label: string; created: number; published: number }>()

  const sorted = [...tenders].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  )

  for (const tender of sorted) {
    const createdDate = new Date(tender.createdAt)
    if (!Number.isNaN(createdDate.getTime())) {
      const key = `${createdDate.getFullYear()}-${String(createdDate.getMonth() + 1).padStart(2, '0')}`
      const label = new Intl.DateTimeFormat('en-US', {
        month: 'short',
        year: '2-digit',
      }).format(createdDate)
      const current = monthBuckets.get(key) ?? { label, created: 0, published: 0 }
      current.created += 1
      monthBuckets.set(key, current)
    }

    if (tender.publishedAt) {
      const pubDate = new Date(tender.publishedAt)
      if (!Number.isNaN(pubDate.getTime())) {
        const key = `${pubDate.getFullYear()}-${String(pubDate.getMonth() + 1).padStart(2, '0')}`
        const label = new Intl.DateTimeFormat('en-US', {
          month: 'short',
          year: '2-digit',
        }).format(pubDate)
        const current = monthBuckets.get(key) ?? { label, created: 0, published: 0 }
        current.published += 1
        monthBuckets.set(key, current)
      }
    }
  }

  return Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, bucket]) => ({
      month: bucket.label,
      created: bucket.created,
      published: bucket.published,
    }))
}

export interface StatusDistributionPoint {
  status: TenderStatus
  count: number
  color: string
}

const STATUS_CHART_COLORS: Record<TenderStatus, string> = {
  Draft: '#94A3B8',
  Open: THEME_COLORS.primaryEmerald,
  Closed: '#F59E0B',
  'Under Evaluation': THEME_COLORS.accentBlue,
  Awarded: '#6366F1',
  Completed: THEME_COLORS.darkEmerald,
  Cancelled: '#EF4444',
}

export function buildStatusDistributionData(
  tenders: Tender[],
): StatusDistributionPoint[] {
  const counts = new Map<TenderStatus, number>()
  for (const tender of tenders) {
    counts.set(tender.status, (counts.get(tender.status) ?? 0) + 1)
  }

  return Array.from(counts.entries()).map(([status, count]) => ({
    status,
    count,
    color: STATUS_CHART_COLORS[status],
  }))
}

export interface QuotationTrendPoint {
  month: string
  submissions: number
}

export function buildQuotationTrendData(
  quotations: QuotationRecord[],
): QuotationTrendPoint[] {
  const buckets = new Map<string, { label: string; submissions: number }>()

  for (const quotation of quotations) {
    const date = new Date(quotation.submittedAt)
    if (Number.isNaN(date.getTime())) {
      continue
    }
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    const label = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      year: '2-digit',
    }).format(date)
    const current = buckets.get(key) ?? { label, submissions: 0 }
    current.submissions += 1
    buckets.set(key, current)
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, bucket]) => ({
      month: bucket.label,
      submissions: bucket.submissions,
    }))
}
