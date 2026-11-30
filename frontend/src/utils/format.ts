export function formatCurrency(amount: number, currency = 'LKR'): string {
  if (currency === 'LKR') {
    return `LKR ${new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 0,
    }).format(amount)}`
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount)
}
