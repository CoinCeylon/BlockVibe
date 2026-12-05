import { computeProfileCompletionPercent } from '../../../utils/quotationCalculations'
import type { SupplierProfile } from '../../../types/supplier'
import { Badge, Card } from '../../ui'

export interface ProfileCompletionProps {
  profile: SupplierProfile
}

export function ProfileCompletion({ profile }: ProfileCompletionProps) {
  const percent = computeProfileCompletionPercent(profile)

  return (
    <Card variant="default" padding="md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Profile Completeness
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Complete organization details help prepopulate tender quotations
          </p>
        </div>
        <Badge
          variant={percent >= 90 ? 'emerald' : 'blue'}
          size="md"
        >
          {percent}% Complete
        </Badge>
      </div>

      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Supplier profile completion"
        className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className="h-full rounded-full bg-[#10B981] transition-all duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>
    </Card>
  )
}
