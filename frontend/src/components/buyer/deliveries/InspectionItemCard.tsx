import {
  INSPECTION_CHECK_STATUSES,
  type InspectionCheckItem,
  type InspectionCheckStatus,
} from '../../../types/inspection'
import { Badge } from '../../ui/Badge'
import { Card } from '../../ui/Card'
import { Select } from '../../ui/Select'

interface InspectionItemCardProps {
  item: InspectionCheckItem
  disabled: boolean
  onUpdate: (status: InspectionCheckStatus, notes: string) => void
}

function getCheckBadgeVariant(
  status: InspectionCheckStatus,
): 'neutral' | 'emerald' | 'red' | 'amber' {
  switch (status) {
    case 'Passed':
      return 'emerald'
    case 'Failed':
      return 'red'
    case 'Manual Review Required':
      return 'amber'
    case 'Not Applicable':
    case 'Not Inspected':
    default:
      return 'neutral'
  }
}

export function InspectionItemCard({
  item,
  disabled,
  onUpdate,
}: InspectionItemCardProps) {
  return (
    <Card padding="sm" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-semibold text-[#0F172A]">
              {item.label}
            </h4>
            {item.mandatory ? (
              <Badge variant="navy" size="sm">
                Mandatory
              </Badge>
            ) : (
              <Badge variant="neutral" size="sm">
                Optional
              </Badge>
            )}
          </div>
        </div>
        <Badge variant={getCheckBadgeVariant(item.status)}>{item.status}</Badge>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs md:grid-cols-3">
        <div>
          <p className="text-[11px] font-semibold text-[#64748B]">
            Tender Requirement
          </p>
          <p className="mt-0.5 text-[#0F172A]">{item.requiredBaseline}</p>
        </div>
        <div>
          <p className="text-[11px] font-semibold text-[#64748B]">
            Awarded Supplier Offer
          </p>
          <p className="mt-0.5 text-[#0F172A]">{item.offeredCommitment}</p>
        </div>
        <div>
          <p className="text-[11px] font-semibold text-[#64748B]">
            Delivered Observation
          </p>
          <p className="mt-0.5 font-medium text-[#0F172A]">
            {item.deliveredObservation}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Select
          label="Inspection Result"
          disabled={disabled}
          value={item.status}
          onChange={(e) =>
            onUpdate(e.target.value as InspectionCheckStatus, item.notes)
          }
          options={INSPECTION_CHECK_STATUSES.map((s) => ({
            label: s,
            value: s,
          }))}
        />
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
            Inspector Notes
          </label>
          <input
            type="text"
            disabled={disabled}
            placeholder="Record count, serial check, packaging condition, or discrepancy details..."
            value={item.notes}
            onChange={(e) => onUpdate(item.status, e.target.value)}
            className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#10B981] focus:outline-none disabled:bg-[#F8FAFC]"
          />
        </div>
      </div>
    </Card>
  )
}
