import { CheckCircle2, Flag } from 'lucide-react'
import { useState } from 'react'
import type {
  DeliveryInspectionRecord,
  InspectionCheckKey,
  InspectionCheckStatus,
  InspectionFindingFlag,
} from '../../../types/inspection'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Textarea } from '../../ui/Textarea'
import { InspectionItemCard } from './InspectionItemCard'

interface InspectionChecklistProps {
  inspection: DeliveryInspectionRecord
  disabled: boolean
  isMutating: boolean
  onUpdateCheck: (
    checkKey: InspectionCheckKey,
    status: InspectionCheckStatus,
    notes: string,
  ) => Promise<unknown>
  onSaveFindings: (
    flags: InspectionFindingFlag[],
    overallSummary: string,
    clarificationNote: string | null,
  ) => Promise<unknown>
  onCompleteInspection: () => Promise<unknown>
}

const AVAILABLE_FLAGS: InspectionFindingFlag[] = [
  'Missing Products',
  'Damaged Products',
  'Incorrect Specifications',
  'Clarification Requested',
]

export function InspectionChecklist({
  inspection,
  disabled,
  isMutating,
  onUpdateCheck,
  onSaveFindings,
  onCompleteInspection,
}: InspectionChecklistProps) {
  const [summaryDraft, setSummaryDraft] = useState(inspection.overallSummary)
  const [clarificationDraft, setClarificationDraft] = useState(
    inspection.clarificationNote ?? '',
  )

  const handleToggleFlag = (flag: InspectionFindingFlag) => {
    if (disabled) return
    const exists = inspection.flags.includes(flag)
    const nextFlags = exists
      ? inspection.flags.filter((f) => f !== flag)
      : [...inspection.flags, flag]
    void onSaveFindings(
      nextFlags,
      summaryDraft,
      clarificationDraft.trim() || null,
    )
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {inspection.checks.map((item) => (
          <InspectionItemCard
            key={item.key}
            item={item}
            disabled={disabled}
            onUpdate={(status, notes) => {
              void onUpdateCheck(item.key, status, notes)
            }}
          />
        ))}
      </div>

      <Card padding="md" className="border-[#E2E8F0] bg-white">
        <div className="flex items-center gap-2">
          <Flag className="h-4 w-4 text-[#0F172A]" aria-hidden="true" />
          <h4 className="text-sm font-semibold text-[#0F172A]">
            Inspection Findings &amp; Overall Assessment
          </h4>
        </div>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Flag discrepancies if products are missing, damaged, non-compliant, or
          require supplier clarification.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {AVAILABLE_FLAGS.map((flag) => {
            const active = inspection.flags.includes(flag)
            return (
              <button
                key={flag}
                type="button"
                disabled={disabled}
                onClick={() => handleToggleFlag(flag)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'border-red-300 bg-red-50 text-red-800'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {flag}
              </button>
            )
          })}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Textarea
            label="Overall Inspection Summary"
            disabled={disabled}
            rows={3}
            placeholder="Summarize physical verification outcome..."
            value={summaryDraft}
            onChange={(e) => setSummaryDraft(e.target.value)}
            onBlur={() => {
              if (!disabled) {
                void onSaveFindings(
                  inspection.flags,
                  summaryDraft,
                  clarificationDraft.trim() || null,
                )
              }
            }}
          />
          <Textarea
            label="Clarification Request Note (Optional)"
            disabled={disabled}
            rows={3}
            placeholder="Details of clarification requested from supplier..."
            value={clarificationDraft}
            onChange={(e) => setClarificationDraft(e.target.value)}
            onBlur={() => {
              if (!disabled) {
                void onSaveFindings(
                  inspection.flags,
                  summaryDraft,
                  clarificationDraft.trim() || null,
                )
              }
            }}
          />
        </div>

        {!disabled ? (
          <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-[#E2E8F0] pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void onSaveFindings(
                  inspection.flags,
                  summaryDraft,
                  clarificationDraft.trim() || null,
                )
              }
            >
              Save Findings
            </Button>
            <Button
              variant="navy"
              size="sm"
              isLoading={isMutating}
              leftIcon={
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              }
              onClick={async () => {
                await onSaveFindings(
                  inspection.flags,
                  summaryDraft,
                  clarificationDraft.trim() || null,
                )
                await onCompleteInspection()
              }}
            >
              Complete Inspection Checklist
            </Button>
          </div>
        ) : null}
      </Card>
    </div>
  )
}
