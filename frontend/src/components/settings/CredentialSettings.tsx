import type { CredentialSettingsState } from '../../types/settings'
import type { CardanoNetwork, WalletProviderId } from '../../types/wallet'
import { Card } from '../ui/Card'
import { Input } from '../ui/Input'
import { Select } from '../ui/Select'

interface CredentialSettingsProps {
  values: CredentialSettingsState
  onChange: (next: CredentialSettingsState) => void
}

export function CredentialSettings({
  values,
  onChange,
}: CredentialSettingsProps) {
  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <h3 className="text-base font-semibold text-[#0F172A]">
        Verification &amp; Wallet Preferences
      </h3>
      <p className="mt-0.5 text-xs text-[#64748B]">
        Configure Midnight credential presentation labels and Cardano
        Preprod/Demo wallet defaults. Seed phrases and private keys are never
        requested.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          label="Preferred Wallet Provider"
          value={values.preferredWalletProvider}
          onChange={(e) =>
            onChange({
              ...values,
              preferredWalletProvider: e.target.value as WalletProviderId,
            })
          }
          options={[
            { label: 'Demo Wallet (Simulated)', value: 'demo' },
            { label: 'Lace Wallet (CIP-30)', value: 'lace' },
            { label: 'Eternl Wallet (CIP-30)', value: 'eternl' },
            { label: 'Nami / Other CIP-30', value: 'nami' },
          ]}
        />
        <Select
          label="Preferred Network"
          value={values.preferredNetwork}
          onChange={(e) =>
            onChange({
              ...values,
              preferredNetwork: e.target.value as CardanoNetwork,
            })
          }
          options={[
            { label: 'Demo Mode', value: 'Demo Mode' },
            {
              label: 'Cardano Preprod Testnet',
              value: 'Cardano Preprod Testnet',
            },
          ]}
        />
        <div className="sm:col-span-2">
          <Input
            label="ZK Credential Issuer Label"
            value={values.zkCredentialIssuerLabel}
            onChange={(e) =>
              onChange({ ...values, zkCredentialIssuerLabel: e.target.value })
            }
          />
        </div>
      </div>
    </Card>
  )
}
