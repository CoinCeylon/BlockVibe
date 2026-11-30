import type { FieldErrors } from '../../../types/auth'
import type { TenderFormValues } from '../../../types/tender'
import type { BudgetTimelineErrorField } from '../../../utils/tenderValidation'
import { Input, Textarea } from '../../ui'

export interface TenderBudgetTimelineProps {
  values: TenderFormValues
  errors: FieldErrors<BudgetTimelineErrorField>
  onFieldChange: <K extends keyof TenderFormValues>(
    field: K,
    value: TenderFormValues[K],
  ) => void
}

export function TenderBudgetTimeline({
  values,
  errors,
  onFieldChange,
}: TenderBudgetTimelineProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Step 3: Budget &amp; Timeline
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Set the LKR budget ceiling, quotation deadline, delivery schedule and
          commercial conditions.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Maximum Budget (LKR)"
          type="number"
          min={1}
          placeholder="e.g. 2500000"
          helperText="Default currency: Sri Lankan Rupee (LKR)"
          value={values.maxBudget}
          onChange={(e) => onFieldChange('maxBudget', e.target.value)}
          error={errors.maxBudget}
          required
        />

        <Input
          label="Currency"
          value={values.currency}
          disabled
          helperText="MVP tenders use LKR."
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Quotation Submission Deadline"
          type="datetime-local"
          value={values.submissionDeadline}
          onChange={(e) => onFieldChange('submissionDeadline', e.target.value)}
          error={errors.submissionDeadline}
          required
        />

        <Input
          label="Expected Delivery Date"
          type="date"
          value={values.expectedDeliveryDate}
          onChange={(e) =>
            onFieldChange('expectedDeliveryDate', e.target.value)
          }
          error={errors.expectedDeliveryDate}
          required
        />
      </div>

      <Input
        label="Delivery Location"
        placeholder="e.g. Demo University Main Campus, Laboratory Block B"
        value={values.deliveryLocation}
        onChange={(e) => onFieldChange('deliveryLocation', e.target.value)}
        error={errors.deliveryLocation}
        required
      />

      <Input
        label="Payment Terms"
        placeholder="e.g. 100% escrow release upon verified delivery confirmation"
        value={values.paymentTerms}
        onChange={(e) => onFieldChange('paymentTerms', e.target.value)}
        error={errors.paymentTerms}
        required
      />

      <Textarea
        label="Additional Commercial Conditions"
        rows={3}
        placeholder="Tax inclusivity, warranty undertakings, penalty clauses or handover notes..."
        value={values.commercialConditions}
        onChange={(e) => onFieldChange('commercialConditions', e.target.value)}
      />
    </div>
  )
}
