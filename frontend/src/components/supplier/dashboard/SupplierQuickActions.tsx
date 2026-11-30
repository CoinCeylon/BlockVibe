import {
  ArrowRight,
  Building2,
  FileSpreadsheet,
  PackageCheck,
  Search,
  ShieldCheck,
  Truck,
  Wallet,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../constants/routes'
import { Badge, Card, CardDescription, CardHeader, CardTitle } from '../../ui'

const SUPPLIER_ACTIONS = [
  {
    title: 'Browse Tenders',
    description: 'Discover open procurement opportunities',
    href: ROUTES.SUPPLIER_BROWSE_TENDERS,
    icon: Search,
    isPlaceholder: false,
  },
  {
    title: 'My Quotations',
    description: 'Manage drafts, submissions & withdrawals',
    href: ROUTES.SUPPLIER_QUOTATIONS,
    icon: FileSpreadsheet,
    isPlaceholder: false,
  },
  {
    title: 'Supplier Profile',
    description: 'Update organization details & credentials',
    href: ROUTES.SUPPLIER_PROFILE,
    icon: Building2,
    isPlaceholder: false,
  },
  {
    title: 'Verification',
    description: 'Eligibility status & proof request flow',
    href: ROUTES.SUPPLIER_VERIFICATION,
    icon: ShieldCheck,
    isPlaceholder: false,
  },
  {
    title: 'Awarded Contracts',
    description: 'View awarded tenders & contract terms',
    href: ROUTES.SUPPLIER_CONTRACTS,
    icon: PackageCheck,
    isPlaceholder: false,
  },
  {
    title: 'Deliveries',
    description: 'Submit handover evidence & track inspection',
    href: ROUTES.SUPPLIER_DELIVERIES,
    icon: Truck,
    isPlaceholder: false,
  },
  {
    title: 'Payments',
    description: 'Escrow status & payout settlement',
    href: ROUTES.SUPPLIER_PAYMENTS,
    icon: Wallet,
    isPlaceholder: false,
  },
]

export function SupplierQuickActions() {
  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Quick Actions</CardTitle>
        <CardDescription>
          Supplier tools and upcoming verification &amp; escrow modules
        </CardDescription>
      </CardHeader>

      <div className="space-y-2.5">
        {SUPPLIER_ACTIONS.map((action) => {
          const Icon = action.icon
          return (
            <Link
              key={action.title}
              to={action.href}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 transition-colors hover:border-[#10B981] hover:bg-emerald-50/30"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-[#10B981]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-[#0F172A]">
                      {action.title}
                    </p>
                    {action.isPlaceholder && (
                      <Badge variant="amber" size="sm">
                        Future Phase
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-[#64748B]">
                    {action.description}
                  </p>
                </div>
              </div>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-[#64748B]"
                aria-hidden="true"
              />
            </Link>
          )
        })}
      </div>
    </Card>
  )
}
