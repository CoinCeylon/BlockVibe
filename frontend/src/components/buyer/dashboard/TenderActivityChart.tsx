import { BarChart3 } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { THEME_COLORS } from '../../../constants/theme'
import type { MonthlyActivityPoint } from '../../../utils/tenderFormatters'
import { Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'

export interface TenderActivityChartProps {
  data: MonthlyActivityPoint[]
}

export function TenderActivityChart({ data }: TenderActivityChartProps) {
  return (
    <Card variant="default" padding="md" className="flex flex-col">
      <CardHeader>
        <CardTitle>Monthly Tender Activity</CardTitle>
        <CardDescription>
          Created vs. published demonstration tenders by month
        </CardDescription>
      </CardHeader>

      {data.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No tender activity yet"
          description="Create or publish a tender to view monthly activity trends."
        />
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={THEME_COLORS.border} />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 12, fill: THEME_COLORS.secondaryText }}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 12, fill: THEME_COLORS.secondaryText }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '12px',
                  borderColor: THEME_COLORS.border,
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar
                dataKey="created"
                name="Created"
                fill={THEME_COLORS.primaryNavy}
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="published"
                name="Published"
                fill={THEME_COLORS.primaryEmerald}
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}
