import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { AuditorProcurementRecordSummary } from '../../../types/audit'
import { Card } from '../../ui/Card'

interface ProcurementStatusChartProps {
  summaries: AuditorProcurementRecordSummary[]
}

const COLORS = ['#0F172A', '#2563EB', '#10B981', '#059669', '#F59E0B', '#64748B']

export function ProcurementStatusChart({
  summaries,
}: ProcurementStatusChartProps) {
  const statusCounts = summaries.reduce<Record<string, number>>((acc, item) => {
    acc[item.tenderStatus] = (acc[item.tenderStatus] ?? 0) + 1
    return acc
  }, {})

  const chartData = Object.entries(statusCounts).map(([status, count]) => ({
    status,
    count,
  }))

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <h3 className="text-base font-semibold text-[#0F172A]">
        Procurement Status Distribution
      </h3>
      <p className="mt-0.5 text-xs text-[#64748B]">
        Authorized tender counts grouped by lifecycle stage.
      </p>

      <div className="mt-4 h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="status" tick={{ fontSize: 11, fill: '#64748B' }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
            <Tooltip />
            <Bar dataKey="count" name="Tenders" radius={[6, 6, 0, 0]}>
              {chartData.map((entry, idx) => (
                <Cell key={entry.status} fill={COLORS[idx % COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}
