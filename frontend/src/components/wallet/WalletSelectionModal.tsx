import { AlertTriangle, CheckCircle2, RefreshCw, ShieldCheck, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useWallet } from '../../hooks/useWallet'
import type { WalletConnectOptions, WalletProviderId } from '../../types/wallet'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

interface WalletSelectionModalProps {
  isOpen: boolean
  onClose: () => void
}

export function WalletSelectionModal({
  isOpen,
  onClose,
}: WalletSelectionModalProps) {
  const {
    wallet,
    detectedWallets,
    isDetecting,
    isConnecting,
    refreshDetectedWallets,
    connectWallet,
    clearWalletError,
  } = useWallet()

  const [selectedTestScenario, setSelectedTestScenario] =
    useState<NonNullable<WalletConnectOptions['simulateOutcome']>>('success')

  const handleSelectWallet = async (providerId: WalletProviderId) => {
    clearWalletError()
    const options: WalletConnectOptions | undefined =
      providerId === 'demo' && selectedTestScenario !== 'success'
        ? { simulateOutcome: selectedTestScenario }
        : undefined
    const nextState = await connectWallet(providerId, options)
    if (nextState.status === 'Connected') {
      onClose()
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Connect Cardano Payment Wallet"
      description="Use FairTender Demo Wallet for simulated escrow testing or connect a CIP-30 wallet on Cardano Preprod Testnet."
      size="lg"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#64748B]">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold text-[#0F172A]">
              Non-Custodial Security & Environment Scope
            </p>
            <p className="mt-0.5">
              FairTender never requests seed phrases, recovery phrases, private
              keys, or wallet passwords. Mainnet connections are disabled; only{' '}
              <span className="font-medium text-[#0F172A]">Demo Mode</span> and{' '}
              <span className="font-medium text-[#0F172A]">
                Cardano Preprod Testnet
              </span>{' '}
              are supported.
            </p>
          </div>
        </div>

        {wallet.errorMessage && wallet.status !== 'Connected' ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">{wallet.status}</p>
              <p className="mt-0.5">{wallet.errorMessage}</p>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold tracking-wide text-[#64748B] uppercase">
            Available Wallet Providers
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void refreshDetectedWallets()}
            isLoading={isDetecting}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Re-scan CIP-30
          </Button>
        </div>

        <div className="space-y-2.5">
          {detectedWallets.map((item) => {
            const isActive =
              wallet.status === 'Connected' && wallet.providerId === item.id
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 transition hover:border-[#0F172A]/25"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Wallet
                      className="h-4 w-4 text-[#0F172A]"
                      aria-hidden="true"
                    />
                    <span className="text-sm font-semibold text-[#0F172A]">
                      {item.name}
                    </span>
                    {item.mode === 'demo' ? (
                      <Badge variant="blue">Simulated Demo</Badge>
                    ) : item.isAvailable ? (
                      <Badge variant="emerald">Detected</Badge>
                    ) : (
                      <Badge variant="neutral">Not Installed</Badge>
                    )}
                    {isActive ? (
                      <Badge
                        variant="emerald"
                        icon={
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        }
                      >
                        Active
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-[#64748B]">
                    {item.description}
                  </p>
                </div>
                <Button
                  variant={item.mode === 'demo' ? 'primary' : 'outline'}
                  size="sm"
                  isLoading={isConnecting}
                  onClick={() => void handleSelectWallet(item.id)}
                >
                  {item.mode === 'demo'
                    ? 'Connect Demo Wallet'
                    : item.isAvailable
                      ? 'Connect CIP-30'
                      : 'Check Extension'}
                </Button>
              </div>
            )
          })}
        </div>

        <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="text-xs font-semibold text-[#0F172A]">
            Demo Connection State Tester (Demo Wallet Only)
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            Verify error handling by simulating user rejection, unavailable wallet,
            or network mismatch when clicking Connect Demo Wallet.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(
              [
                ['success', 'Normal Connection'],
                ['rejected', 'Simulate Rejected'],
                ['unavailable', 'Simulate Unavailable'],
                ['network-mismatch', 'Simulate Network Mismatch'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setSelectedTestScenario(value)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  selectedTestScenario === value
                    ? 'border-[#0F172A] bg-[#0F172A] text-white'
                    : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  )
}
