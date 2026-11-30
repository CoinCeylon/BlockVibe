import type { VerificationRequestHistoryItem } from '../../../types/verification'
import { VerificationHistoryTable } from '../../verification/VerificationHistoryTable'

export interface VerificationRequestHistoryProps {
  history: VerificationRequestHistoryItem[]
}

export function VerificationRequestHistory({
  history,
}: VerificationRequestHistoryProps) {
  return <VerificationHistoryTable history={history} />
}
