import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { AuditorProcurementRecordSummary } from '../../../types/audit'
import { Card } from '../../ui/Card'

interface AuditActivityChartProps {
  summaries: AuditorProcurementRecordSummary[]
}

export function AuditActivityChart({ summaries }: AuditActivityChartProps) {
  const deliveryAccepted = summaries.filter(
    (s) => s.deliveryStatus === 'Accepted' || s.deliveryStatus === 'Completed',
  ).length
  const deliveryPending = summaries.filter((s) =>
    ['Awaiting Preparation', 'Preparing', 'Draft', 'Submitted', 'Awaiting Inspection', 'Under Inspection'].includes(
      s.deliveryStatus,
    ),
  ).length
  const deliveryRejected = summaries.filter((s) =>
    ['Rejected', 'Correction Required'].includes(s.deliveryStatus),
  ).length
  const escrowFundedOrActive = summaries.filter((s) =>
    ['Funded', 'Awaiting Delivery', 'Delivery Confirmed', 'Release Pending'].includes(
      s.settlementStatus,
    ),
  ).length
  const escrowReleased = summaries.filter(
    (s) => s.settlementStatus === 'Released',
  ).length

  const data = [
    { stage: 'Deliveries Pending', count: deliveryPending },
    { stage: 'Deliveries Accepted', count: deliveryAccepted },
    { stage: 'Deliveries Rejected', count: deliveryRejected },
    { stage: 'Escrows Funded', count: escrowFundedOrActive },
    { stage: 'Escrows Settled', count: escrowReleased },
  ]

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <h3 className="text-base font-semibold text-[#0F172A]">
        Delivery &amp; Settlement Outcomes
      </h3>
      <p className="mt-0.5 text-xs text-[#64748B]">
        Record counts across delivery inspection and escrow settlement (LKR and
        tADA amounts remain separated).
      </p>

      <div className="mt-4 h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="stage" tick={{ fontSize: 10, fill: '#64748B' }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
            <Tooltip />
            <Bar
              dataKey="count"
              name="Records"
              fill="#10B981"
              radius={[6, 6, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
