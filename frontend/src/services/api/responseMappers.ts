import type { PaginatedApiResponse } from '../../types/api'

export function mapBackendIdentifier(
  value: string | number | null | undefined,
  fallback = '',
): string {
  if (value === null || value === undefined) return fallback
  return String(value).trim()
}

export function mapNullableIsoDate(
  value: string | null | undefined,
): string | null {
  if (!value || typeof value !== 'string') return null
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? null : new Date(ms).toISOString()
}

export function mapMonetaryLkr(
  value: number | string | null | undefined,
  fallback = 0,
): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

/**
 * Converts integer Cardano lovelace units (1 ADA = 1,000,000 lovelace) safely to tADA.
 * Never converts or mixes LKR contract amounts with ADA values.
 */
export function lovelaceToTada(
  lovelace: bigint | number | string | null | undefined,
): number | null {
  if (lovelace === null || lovelace === undefined) return null
  try {
    const parsed =
      typeof lovelace === 'bigint'
        ? lovelace
        : BigInt(String(lovelace).split('.')[0])
    const whole = Number(parsed / 1_000_000n)
    const remainder = Number(parsed % 1_000_000n) / 1_000_000
    return Number((whole + remainder).toFixed(6))
  } catch {
    return null
  }
}

export function mapEnumWithFallback<T extends string>(
  rawValue: string | null | undefined,
  allowedValues: readonly T[],
  fallback: T,
): T {
  if (rawValue && allowedValues.includes(rawValue as T)) {
    return rawValue as T
  }
  return fallback
}

export function mapPaginatedResponse<TRaw, TMapped>(
  raw: {
    items?: TRaw[]
    total?: number
    page?: number
    page_size?: number
    pageSize?: number
    has_next?: boolean
    hasNextPage?: boolean
  },
  mapper: (item: TRaw) => TMapped,
): PaginatedApiResponse<TMapped> {
  const rawItems = Array.isArray(raw.items) ? raw.items : []
  const page = typeof raw.page === 'number' ? raw.page : 1
  const pageSize =
    typeof raw.pageSize === 'number'
      ? raw.pageSize
      : typeof raw.page_size === 'number'
        ? raw.page_size
        : rawItems.length
  const total = typeof raw.total === 'number' ? raw.total : rawItems.length

  return {
    items: rawItems.map(mapper),
    total,
    page,
    pageSize,
    hasNextPage: Boolean(raw.hasNextPage ?? raw.has_next ?? page * pageSize < total),
  }
}
