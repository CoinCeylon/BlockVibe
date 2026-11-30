import { Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../constants/routes'
import { useAuth } from '../../../hooks/useAuth'
import { Badge, Button, Card } from '../../ui'

export function SupplierWelcome() {
  const { user } = useAuth()

  return (
    <Card variant="default" padding="md">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="emerald" size="sm" dot>
              Supplier Bidding Portal
            </Badge>
            <Badge variant="amber" size="sm">
              Demo Mode · Synthetic Data
            </Badge>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-[#0F172A]">
            Welcome back, {user?.fullName ?? 'Supplier Representative'}
          </h2>
          <p className="text-sm text-[#64748B]">
            <span className="font-semibold text-[#0F172A]">
              {user?.organizationName ?? 'Supplier Organization'}
            </span>{' '}
            — Discover published tenders, prepare confidential quotations and
            track verification and settlement progress.
          </p>
        </div>

        <Link to={ROUTES.SUPPLIER_BROWSE_TENDERS}>
          <Button
            variant="primary"
            size="md"
            leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          >
            Browse Tenders
          </Button>
        </Link>
      </div>
    </Card>
  )
}
