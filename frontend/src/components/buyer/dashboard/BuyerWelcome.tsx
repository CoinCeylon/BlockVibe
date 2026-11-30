import { FilePlus2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../constants/routes'
import { useAuth } from '../../../hooks/useAuth'
import { Badge, Button, Card } from '../../ui'

export function BuyerWelcome() {
  const { user } = useAuth()

  return (
    <Card variant="default" padding="md">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="emerald" size="sm" dot>
              Buyer Procurement Portal
            </Badge>
            <Badge variant="amber" size="sm">
              Demo Mode · Synthetic Data
            </Badge>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-[#0F172A]">
            Welcome back, {user?.fullName ?? 'Procurement Officer'}
          </h2>
          <p className="text-sm text-[#64748B]">
            <span className="font-semibold text-[#0F172A]">
              {user?.organizationName ?? 'Demo University'}
            </span>{' '}
            — Manage tenders, monitor sealed quotation submissions and track
            procurement progress across your organization.
          </p>
        </div>

        <Link to={ROUTES.BUYER_CREATE_TENDER}>
          <Button
            variant="primary"
            size="md"
            leftIcon={<FilePlus2 className="h-4 w-4" aria-hidden="true" />}
          >
            Create Tender
          </Button>
        </Link>
      </div>
    </Card>
  )
}
