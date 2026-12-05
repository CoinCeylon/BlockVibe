import { Sparkles } from 'lucide-react'
import type {
  ExtractedFieldKey,
  ExtractedFieldRecord,
  FieldReviewStatus,
} from '../../../types/analysis'
import { Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'
import { ExtractedFieldCard } from './ExtractedFieldCard'

export interface ExtractedFieldsPanelProps {
  fields: ExtractedFieldRecord[]
  isBusy: boolean
  onUpdateField: (
    fieldKey: ExtractedFieldKey,
    reviewedValue: string | number,
    reviewStatus: FieldReviewStatus,
    reviewNote?: string,
  ) => Promise<void>
}

export function ExtractedFieldsPanel({
  fields,
  isBusy,
  onUpdateField,
}: ExtractedFieldsPanelProps) {
  const confirmedCount = fields.filter(
    (f) => f.reviewStatus === 'Confirmed' || f.reviewStatus === 'Corrected',
  ).length

  return (
    <Card variant="default" padding="md">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <CardHeader className="mb-0">
          <CardTitle>Extracted Structured Information</CardTitle>
          <CardDescription>
            Corrections are stored in the review record only and never alter the
            original supplier submission
          </CardDescription>
        </CardHeader>
        <span className="rounded-lg bg-[#F8FAFC] px-2.5 py-1 text-xs font-semibold text-[#0F172A]">
          {confirmedCount} / {fields.length} Reviewed
        </span>
      </div>

      {fields.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No extracted fields yet"
          description="Run the simulated demo analysis to extract structured quotation fields for human review."
        />
      ) : (
        <div className="max-h-[540px] space-y-3 overflow-y-auto pr-1">
          {fields.map((field) => (
            <ExtractedFieldCard
              key={field.key}
              field={field}
              isBusy={isBusy}
              onConfirmOrEdit={onUpdateField}
            />
          ))}
        </div>
      )}
    </Card>
  )
}
