import {
  ArrowRight,
  ClipboardCheck,
  FilePlus2,
  FileSpreadsheet,
  FolderKanban,
  ShieldCheck,
  Sparkles,
  Truck,
  Vault,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../constants/routes'
import { Badge, Card, CardDescription, CardHeader, CardTitle } from '../../ui'

const QUICK_ACTIONS = [
  {
    title: 'Create Tender',
    description: 'Launch the 6-step tender builder',
    href: ROUTES.BUYER_CREATE_TENDER,
    icon: FilePlus2,
    isPlaceholder: false,
  },
  {
    title: 'Manage Tenders',
    description: 'Filter, edit drafts, publish or cancel',
    href: ROUTES.BUYER_TENDERS,
    icon: FolderKanban,
    isPlaceholder: false,
  },
  {
    title: 'View Quotations',
    description: 'Monitor sealed & post-deadline bids',
    href: ROUTES.BUYER_QUOTATIONS,
    icon: FileSpreadsheet,
    isPlaceholder: false,
  },
  {
    title: 'AI Document Analysis',
    description: 'Simulated extraction, matching & comparison',
    href: ROUTES.BUYER_ANALYSIS,
    icon: Sparkles,
    isPlaceholder: false,
  },
  {
    title: 'Supplier Verification',
    description: 'Midnight verification prep & integrity',
    href: ROUTES.BUYER_VERIFICATION,
    icon: ShieldCheck,
    isPlaceholder: false,
  },
  {
    title: 'Payment Escrow',
    description: 'Wallet connection, funding & settlement',
    href: ROUTES.BUYER_ESCROW,
    icon: Vault,
    isPlaceholder: false,
  },
  {
    title: 'Deliveries & Inspection',
    description: 'Inspect handover evidence & accept products',
    href: ROUTES.BUYER_DELIVERIES,
    icon: Truck,
    isPlaceholder: false,
  },
  {
    title: 'Audit Records',
    description: 'Review shared tender & settlement trails',
    href: ROUTES.BUYER_AUDIT_RECORDS,
    icon: ClipboardCheck,
    isPlaceholder: false,
  },
]

export function BuyerQuickActions() {
  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Quick Actions</CardTitle>
        <CardDescription>
          Jump directly to buyer workflows and upcoming modules
        </CardDescription>
      </CardHeader>

      <div className="space-y-2.5">
        {QUICK_ACTIONS.map((action) => {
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
