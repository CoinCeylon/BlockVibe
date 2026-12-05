import { Globe, Layers } from 'lucide-react'
import type { CardanoNetwork } from '../../types/wallet'
import { Badge } from '../ui/Badge'

interface NetworkIndicatorProps {
  network: CardanoNetwork
  isDemoWallet?: boolean
}

export function NetworkIndicator({
  network,
  isDemoWallet = true,
}: NetworkIndicatorProps) {
  const isPreprod = network === 'Cardano Preprod Testnet' && !isDemoWallet
  return (
    <Badge
      variant={isPreprod ? 'emerald' : 'navy'}
      icon={
        isPreprod ? (
          <Globe className="h-3 w-3" aria-hidden="true" />
        ) : (
          <Layers className="h-3 w-3" aria-hidden="true" />
        )
      }
    >
      {network}
    </Badge>
  )
}
