import { BarChart3 } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { THEME_COLORS } from '../../../constants/theme'
import type { ComparisonRow } from '../../../types/comparison'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'

export interface PriceComparisonChartProps {
  rows: ComparisonRow[]
  maxBudget: number
}

export function PriceComparisonChart({
  rows,
  maxBudget,
}: PriceComparisonChartProps) {
  const data = rows.map((row) => ({
    name: row.quotationReference,
    supplier: row.supplierName,
    totalPriceLkr: row.totalPriceLkr,
    passes: row.passesNumericalRequirements,
  }))

  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Quoted Price Comparison (LKR)</CardTitle>
        <CardDescription>
          Emerald bars pass listed numerical rules; dashed line shows buyer
          maximum budget ({formatLkr(maxBudget)})
        </CardDescription>
      </CardHeader>

      {data.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No price data to chart"
          description="Select at least one quotation to visualize pricing."
        />
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 16, left: 10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={THEME_COLORS.border} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 12, fill: THEME_COLORS.secondaryText }}
              />
              <YAxis
                tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                tick={{ fontSize: 11, fill: THEME_COLORS.secondaryText }}
              />
              <Tooltip
                formatter={(value) => [
                  formatLkr(Number(value)),
                  'Total Price',
                ]}
              />
              <ReferenceLine
                y={maxBudget}
                stroke={THEME_COLORS.primaryNavy}
                strokeDasharray="4 4"
              />
              <Bar dataKey="totalPriceLkr" radius={[6, 6, 0, 0]}>
                {data.map((entry) => (
                  <Cell
                    key={entry.name}
                    fill={
                      entry.passes ? THEME_COLORS.primaryEmerald : '#F59E0B'
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}
