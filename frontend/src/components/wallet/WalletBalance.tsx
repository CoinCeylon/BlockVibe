import { Coins } from 'lucide-react'
import { formatTada } from '../../utils/transactionFormatters'

interface WalletBalanceProps {
  balanceTada: number | null
  isDemoWallet?: boolean
}

export function WalletBalance({
  balanceTada,
  isDemoWallet = false,
}: WalletBalanceProps) {
  return (
    <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#0F172A]">
      <Coins className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
      <span>
        {balanceTada === null
          ? 'Preprod balance synced via provider'
          : formatTada(balanceTada)}
      </span>
      {isDemoWallet && balanceTada !== null ? (
        <span className="text-[11px] font-normal text-[#64748B]">(Demo)</span>
      ) : null}
    </div>
  )
}
