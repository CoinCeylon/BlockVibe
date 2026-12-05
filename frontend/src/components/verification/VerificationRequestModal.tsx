import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import type {
  VerificationRequirementRecord,
  VerificationStatus,
} from '../../types/verification'
import type { RequestVerificationInput } from '../../services/verificationService'
import { Button, Modal, Select } from '../ui'
import { PrivacyDisclosureNotice } from './PrivacyDisclosureNotice'
import { VerificationProgress } from './VerificationProgress'

export interface VerificationRequestModalProps {
  requirement: VerificationRequirementRecord | null
  isOpen: boolean
  isBusy: boolean
  onClose: () => void
  onSubmitRequest: (
    input: RequestVerificationInput,
  ) => Promise<VerificationRequirementRecord>
}

const DEMO_OUTCOME_OPTIONS = [
  {
    value: 'Verified',
    label: 'Simulate Success (Verified — Demo Result)',
  },
  {
    value: 'Failed',
    label: 'Simulate Failed Proof (Requirement Not Met)',
  },
  {
    value: 'Service Unavailable',
    label: 'Simulate Midnight Service Unavailable Error',
  },
]

export function VerificationRequestModal({
  requirement,
  isOpen,
  isBusy,
  onClose,
  onSubmitRequest,
}: VerificationRequestModalProps) {
  const [simulatedOutcome, setSimulatedOutcome] = useState<
    'Verified' | 'Failed' | 'Service Unavailable'
  >('Verified')
  const [progressState, setProgressState] = useState<
    VerificationStatus | 'Idle'
  >('Idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  if (!requirement) {
    return null
  }

  const handleRequest = async () => {
    setErrorMessage(null)
    setProgressState('Processing')
    try {
      const updated = await onSubmitRequest({
        requirementId: requirement.id,
        simulatedOutcome,
      })
      setProgressState(updated.status)
    } catch (err) {
      setProgressState(
        simulatedOutcome === 'Service Unavailable'
          ? 'Service Unavailable'
          : 'Failed',
      )
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Verification request failed.',
      )
    }
  }

  const handleClose = () => {
    setProgressState('Idle')
    setErrorMessage(null)
    onClose()
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Request Eligibility Verification"
      description={`${requirement.tenderReference} · ${requirement.requirementName}`}
      size="lg"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={handleClose}>
            Close
          </Button>
          <Button
            variant="primary"
            size="sm"
            isLoading={isBusy}
            onClick={() => void handleRequest()}
            leftIcon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
          >
            {progressState === 'Failed' ||
            progressState === 'Service Unavailable'
              ? 'Retry Verification'
              : 'Request Verification'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
          <p className="text-[#64748B]">Applicable Requirement</p>
          <p className="mt-1 text-sm font-bold text-[#0F172A]">
            {requirement.requirementName}
          </p>
          <p className="mt-1 text-[#0F172A]">
            Condition: <strong>{requirement.requiredCondition}</strong>
          </p>
        </div>

        <PrivacyDisclosureNotice
          privateAttribute={requirement.privateAttributeDescription}
          publicCondition={requirement.publicConditionDescription}
        />

        <Select
          label="Demo Outcome Simulation (No Live Midnight SDK Connected)"
          options={DEMO_OUTCOME_OPTIONS}
          value={simulatedOutcome}
          onChange={(e) =>
            setSimulatedOutcome(
              e.target.value as 'Verified' | 'Failed' | 'Service Unavailable',
            )
          }
          helperText="Never collects wallet seed phrases or private keys."
        />

        <VerificationProgress status={progressState} />

        {errorMessage && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {errorMessage}
          </p>
        )}
      </div>
    </Modal>
  )
}
