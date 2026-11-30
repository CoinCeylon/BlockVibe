import { TrendingUp } from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { THEME_COLORS } from '../../../constants/theme'
import type { QuotationTrendPoint } from '../../../utils/tenderFormatters'
import { Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'

export interface QuotationTrendChartProps {
  data: QuotationTrendPoint[]
}

export function QuotationTrendChart({ data }: QuotationTrendChartProps) {
  return (
    <Card variant="default" padding="md" className="flex flex-col">
      <CardHeader>
        <CardTitle>Quotation Submission Trends</CardTitle>
        <CardDescription>
          Monthly volume of supplier quotation submissions
        </CardDescription>
      </CardHeader>

      {data.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="No quotation submissions yet"
          description="Submission trend data will populate when supplier packages arrive."
        />
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="quotationAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor={THEME_COLORS.accentBlue}
                    stopOpacity={0.25}
                  />
                  <stop
                    offset="95%"
                    stopColor={THEME_COLORS.accentBlue}
                    stopOpacity={0}
                  />
                </linearGradient>
              </defs>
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
              <Area
                type="monotone"
                dataKey="submissions"
                name="Quotations"
                stroke={THEME_COLORS.accentBlue}
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#quotationAreaFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}
