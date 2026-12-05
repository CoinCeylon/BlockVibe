import { Check, Copy, LogOut, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useWallet } from '../../hooks/useWallet'
import { shortenWalletAddress } from '../../utils/transactionFormatters'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { NetworkIndicator } from './NetworkIndicator'
import { WalletBalance } from './WalletBalance'
import { WalletStatusBadge } from './WalletStatusBadge'

interface WalletAccountSummaryProps {
  onOpenConnectModal: () => void
}

export function WalletAccountSummary({
  onOpenConnectModal,
}: WalletAccountSummaryProps) {
  const { wallet, disconnectWallet } = useWallet()
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    if (!wallet.address) return
    try {
      await navigator.clipboard.writeText(wallet.address)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore clipboard failures
    }
  }

  if (wallet.status !== 'Connected') {
    return (
      <Card padding="sm" className="border-[#E2E8F0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A]/5 text-[#0F172A]">
              <Wallet className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-[#0F172A]">
                  Cardano Escrow Wallet
                </p>
                <WalletStatusBadge status={wallet.status} />
                <NetworkIndicator network={wallet.network} />
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {wallet.errorMessage ||
                  'Connect Demo Wallet for Phase 8 testing or detect a CIP-30 Preprod Testnet wallet.'}
              </p>
            </div>
          </div>
          <Button variant="primary" size="sm" onClick={onOpenConnectModal}>
            Connect Wallet
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <Card padding="sm" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#10B981]/10 text-[#059669]">
            <Wallet className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-[#0F172A]">
                {wallet.providerName}
              </span>
              <WalletStatusBadge
                status={wallet.status}
                isDemoWallet={wallet.isDemoWallet}
              />
              <NetworkIndicator
                network={wallet.network}
                isDemoWallet={wallet.isDemoWallet}
              />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
              <span className="font-mono text-[#0F172A]">
                {shortenWalletAddress(wallet.address)}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 text-[11px] font-medium text-[#0F172A] hover:bg-[#E2E8F0]/50"
                title="Copy wallet identifier"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-[#059669]" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
              <WalletBalance
                balanceTada={wallet.balanceTada}
                isDemoWallet={wallet.isDemoWallet}
              />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onOpenConnectModal}>
            Switch
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void disconnectWallet()}
            leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Disconnect
          </Button>
        </div>
      </div>
    </Card>
  )
}
