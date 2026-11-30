import { Wallet } from 'lucide-react'
import { useState } from 'react'
import { useWallet } from '../../hooks/useWallet'
import { shortenWalletAddress } from '../../utils/transactionFormatters'
import { Button } from '../ui/Button'
import { WalletSelectionModal } from './WalletSelectionModal'

interface WalletConnectButtonProps {
  size?: 'sm' | 'md'
}

export function WalletConnectButton({ size = 'md' }: WalletConnectButtonProps) {
  const { wallet } = useWallet()
  const [isOpen, setIsOpen] = useState(false)

  const isConnected = wallet.status === 'Connected'

  return (
    <>
      <Button
        variant={isConnected ? 'outline' : 'navy'}
        size={size}
        onClick={() => setIsOpen(true)}
        leftIcon={<Wallet className="h-4 w-4" aria-hidden="true" />}
      >
        {isConnected
          ? `${wallet.isDemoWallet ? 'Demo Wallet' : wallet.providerName}: ${shortenWalletAddress(wallet.address)}`
          : 'Connect Wallet'}
      </Button>
      <WalletSelectionModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  )
}
