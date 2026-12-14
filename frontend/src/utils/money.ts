export const MAX_SAFE_INTEGER_MINOR = Number.MAX_SAFE_INTEGER // 9007199254740991

const LKR_INPUT_PATTERN = /^\d+(?:\.(\d+))?$/

/**
 * Converts a user-entered LKR rupee amount into exact integer minor units
 * (1 LKR = 100 minor units) using string parsing to avoid floating-point errors.
 */
export function rupeesToMinorUnits(rawRupees: string | number): number {
  const normalized =
    typeof rawRupees === 'number'
      ? Number.isFinite(rawRupees)
        ? String(rawRupees)
        : ''
      : rawRupees.trim().replace(/,/g, '')

  if (!normalized) {
    throw new Error('Maximum budget in LKR is required.')
  }

  const match = LKR_INPUT_PATTERN.exec(normalized)
  if (!match) {
    throw new Error(
      'Maximum budget must be a valid positive LKR amount without currency symbols.',
    )
  }

  const [wholePart, fractionPart = ''] = normalized.split('.')
  if (fractionPart.length > 2) {
    throw new Error(
      'Unsupported decimal precision: enter at most 2 decimal places for LKR.',
    )
  }

  const minorBigInt =
    BigInt(wholePart) * 100n + BigInt(fractionPart.padEnd(2, '0'))

  if (minorBigInt <= 0n) {
    throw new Error('Maximum budget must be greater than zero.')
  }

  if (minorBigInt > BigInt(MAX_SAFE_INTEGER_MINOR)) {
    throw new Error('Maximum budget exceeds safe integer limit.')
  }

  return Number(minorBigInt)
}

export function validateRupeesInput(rawRupees: string | number): string | null {
  try {
    rupeesToMinorUnits(rawRupees)
    return null
  } catch (err) {
    return err instanceof Error ? err.message : 'Invalid LKR budget amount.'
  }
}

/**
 * Converts backend integer LKR minor units to numeric LKR rupees cleanly.
 */
export function minorUnitsToRupees(minorUnits: number): number {
  if (!Number.isSafeInteger(minorUnits) || minorUnits < 0) {
    throw new Error('Minor monetary units must be a nonnegative safe integer.')
  }
  const whole = Math.floor(minorUnits / 100)
  const cents = minorUnits % 100
  return Number(`${whole}.${String(cents).padStart(2, '0')}`)
}

export function minorUnitsToEditableRupeesString(minorUnits: number): string {
  if (!Number.isSafeInteger(minorUnits) || minorUnits < 0) {
    return ''
  }
  const whole = Math.floor(minorUnits / 100)
  const cents = minorUnits % 100
  return cents === 0 ? String(whole) : `${whole}.${String(cents).padStart(2, '0')}`
}

/**
 * Parses a nonnegative LKR rupee amount (zero allowed) into exact integer minor
 * units using decimal string parsing (never floating-point arithmetic).
 */
export function nonNegativeRupeesToMinorUnits(
  rawRupees: string | number,
  fieldLabel = 'Amount',
): number {
  const normalized =
    typeof rawRupees === 'number'
      ? Number.isFinite(rawRupees)
        ? String(rawRupees)
        : ''
      : rawRupees.trim().replace(/,/g, '')

  if (!normalized) {
    throw new Error(`${fieldLabel} is required.`)
  }

  const match = LKR_INPUT_PATTERN.exec(normalized)
  if (!match) {
    throw new Error(
      `${fieldLabel} must be a valid nonnegative LKR amount without currency symbols.`,
    )
  }

  const [wholePart, fractionPart = ''] = normalized.split('.')
  if (fractionPart.length > 2) {
    throw new Error(
      `${fieldLabel}: enter at most 2 decimal places for LKR.`,
    )
  }

  const minorBigInt =
    BigInt(wholePart) * 100n + BigInt(fractionPart.padEnd(2, '0'))

  if (minorBigInt < 0n || minorBigInt > BigInt(MAX_SAFE_INTEGER_MINOR)) {
    throw new Error(`${fieldLabel} exceeds supported safe integer limit.`)
  }

  return Number(minorBigInt)
}

/**
 * Parses an optional nonnegative LKR rupee input into integer minor units or null.
 * Blank strings and null/undefined stay null; "0" parses to integer 0.
 */
export function nullableNonNegativeRupeesToMinorUnits(
  rawRupees: string | number | null | undefined,
  fieldLabel = 'Amount',
): number | null {
  if (rawRupees === null || rawRupees === undefined) {
    return null
  }
  if (typeof rawRupees === 'string' && rawRupees.trim() === '') {
    return null
  }
  return nonNegativeRupeesToMinorUnits(rawRupees, fieldLabel)
}

export function nullableMinorUnitsToEditableRupeesString(
  minorUnits: number | null | undefined,
): string {
  if (minorUnits === null || minorUnits === undefined) {
    return ''
  }
  return minorUnitsToEditableRupeesString(minorUnits)
}

export function formatLkrFromMinorUnits(minorUnits: number): string {
  if (!Number.isSafeInteger(minorUnits) || minorUnits < 0) {
    return 'LKR 0'
  }
  const hasCents = minorUnits % 100 !== 0
  const value = minorUnitsToRupees(minorUnits)
  return `LKR ${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(value)}`
}
