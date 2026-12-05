import { useCallback, useState } from 'react'
import { awardTenderToRecommendedSupplier } from '../services/contractService'
import type { AwardedContractRecord } from '../types/contract'

export function useContractAward() {
  const [isAwarding, setIsAwarding] = useState(false)
  const [awardError, setAwardError] = useState<string | null>(null)
  const [awardedContract, setAwardedContract] =
    useState<AwardedContractRecord | null>(null)

  const confirmAward = useCallback(
    async (tenderId: string, quotationId: string, buyerName: string) => {
      setIsAwarding(true)
      setAwardError(null)
      try {
        const contract = await awardTenderToRecommendedSupplier({
          tenderId,
          quotationId,
          buyerName,
        })
        setAwardedContract(contract)
        return contract
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Unable to confirm award.'
        setAwardError(msg)
        throw err
      } finally {
        setIsAwarding(false)
      }
    },
    [],
  )

  return {
    isAwarding,
    awardError,
    awardedContract,
    confirmAward,
  }
}
