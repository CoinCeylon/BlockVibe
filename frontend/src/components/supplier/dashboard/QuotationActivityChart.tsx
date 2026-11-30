import { BarChart3 } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { THEME_COLORS } from '../../../constants/theme'
import type { QuotationRecord } from '../../../types/quotation'
import {
  buildAwardedVsUnsuccessfulData,
  buildSupplierMonthlySubmissions,
  buildSupplierStatusDistribution,
} from '../../../utils/quotationCalculations'
import { Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'

export interface QuotationActivityChartProps {
  quotations: QuotationRecord[]
}

export function QuotationActivityChart({
  quotations,
}: QuotationActivityChartProps) {
  const monthlyData = buildSupplierMonthlySubmissions(quotations)
  const statusData = buildSupplierStatusDistribution(quotations)
  const outcomeData = buildAwardedVsUnsuccessfulData(quotations)

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card variant="default" padding="md">
        <CardHeader>
          <CardTitle>Monthly Submissions</CardTitle>
          <CardDescription>Submitted quotations by month</CardDescription>
        </CardHeader>
        {monthlyData.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No submissions yet"
            description="Submit a quotation to visualize monthly trends."
          />
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyData}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={THEME_COLORS.border} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12, fill: THEME_COLORS.secondaryText }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: THEME_COLORS.secondaryText }}
                />
                <Tooltip />
                <Bar
                  dataKey="submissions"
                  name="Submissions"
                  fill={THEME_COLORS.primaryEmerald}
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <Card variant="default" padding="md">
        <CardHeader>
          <CardTitle>Status Distribution</CardTitle>
          <CardDescription>Current status of your quotations</CardDescription>
        </CardHeader>
        {statusData.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No quotation statuses"
            description="Draft or submitted quotations will appear here."
          />
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="45%"
                  innerRadius={42}
                  outerRadius={70}
                  paddingAngle={2}
                >
                  {statusData.map((entry) => (
                    <Cell key={entry.status} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <Card variant="default" padding="md">
        <CardHeader>
          <CardTitle>Awarded vs. Unsuccessful</CardTitle>
          <CardDescription>Outcome breakdown across bids</CardDescription>
        </CardHeader>
        {outcomeData.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="No bid outcomes yet"
            description="Award and evaluation outcomes will populate here."
          />
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={outcomeData}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={THEME_COLORS.border} />
                <XAxis
                  dataKey="outcome"
                  tick={{ fontSize: 11, fill: THEME_COLORS.secondaryText }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: THEME_COLORS.secondaryText }}
                />
                <Tooltip />
                <Bar dataKey="count" name="Quotations" radius={[6, 6, 0, 0]}>
                  {outcomeData.map((entry) => (
                    <Cell key={entry.outcome} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  )
}
