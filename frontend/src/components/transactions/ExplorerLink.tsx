import { ExternalLink } from 'lucide-react'
import type { CardanoNetwork } from '../../types/wallet'
import { getExplorerTransactionUrl } from '../../utils/transactionFormatters'

interface ExplorerLinkProps {
  onChainTxHash: string | null
  demoReference: string
  network: CardanoNetwork
  isDemoTransaction: boolean
}

export function ExplorerLink({
  onChainTxHash,
  demoReference,
  network,
  isDemoTransaction,
}: ExplorerLinkProps) {
  const explorerUrl = getExplorerTransactionUrl(
    onChainTxHash,
    network,
    isDemoTransaction,
  )

  if (!explorerUrl || !onChainTxHash) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] text-[#64748B]">
        {demoReference}
        <span className="font-sans text-[10px] font-medium text-[#64748B]">
          (Demo Ref)
        </span>
      </span>
    )
  }

  return (
    <a
      href={explorerUrl}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#2563EB] hover:underline"
    >
      {onChainTxHash.slice(0, 10)}...{onChainTxHash.slice(-6)}
      <ExternalLink className="h-3 w-3" aria-hidden="true" />
    </a>
  )
}
