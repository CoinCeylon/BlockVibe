import { PieChart as PieChartIcon } from 'lucide-react'
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import { THEME_COLORS } from '../../../constants/theme'
import type { StatusDistributionPoint } from '../../../utils/tenderFormatters'
import { Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'

export interface TenderStatusChartProps {
  data: StatusDistributionPoint[]
}

export function TenderStatusChart({ data }: TenderStatusChartProps) {
  return (
    <Card variant="default" padding="md" className="flex flex-col">
      <CardHeader>
        <CardTitle>Tender Status Distribution</CardTitle>
        <CardDescription>
          Current breakdown across lifecycle stages
        </CardDescription>
      </CardHeader>

      {data.length === 0 ? (
        <EmptyState
          icon={PieChartIcon}
          title="No tenders available"
          description="Status breakdown will appear once tender records exist."
        />
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="count"
                nameKey="status"
                cx="50%"
                cy="45%"
                innerRadius={48}
                outerRadius={78}
                paddingAngle={2}
              >
                {data.map((entry) => (
                  <Cell key={entry.status} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  borderRadius: '12px',
                  borderColor: THEME_COLORS.border,
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}
