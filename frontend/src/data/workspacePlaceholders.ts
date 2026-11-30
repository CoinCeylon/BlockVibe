import { Settings } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ROUTES } from '../constants/routes'
import type { UserRole } from '../types/common'

export interface WorkspaceModuleMetadata {
  path: string
  role: UserRole
  title: string
  description: string
  icon: LucideIcon
  plannedCapabilities: string[]
}

export const WORKSPACE_MODULE_PAGES: WorkspaceModuleMetadata[] = [
  {
    path: ROUTES.BUYER_SETTINGS,
    role: 'buyer',
    title: 'Settings',
    description:
      'Configure buyer organization profile, preferences and demo workspace settings.',
    icon: Settings,
    plannedCapabilities: [
      'Organization profile and representative details',
      'Default tender evaluation templates',
      'Cardano Preprod & Demo Wallet preferences',
      'Notification and security preferences',
    ],
  },
  {
    path: ROUTES.SUPPLIER_SETTINGS,
    role: 'supplier',
    title: 'Settings',
    description:
      'Manage supplier business profile, credentials and payout preferences.',
    icon: Settings,
    plannedCapabilities: [
      'Update business registration and contact info',
      'Manage compliance credentials for ZK proofs',
      'Configure Cardano Preprod payout wallet address',
      'Notification preferences',
    ],
  },
  {
    path: ROUTES.AUDITOR_SETTINGS,
    role: 'auditor',
    title: 'Settings',
    description:
      'Manage demo auditor profile and institutional oversight preferences.',
    icon: Settings,
    plannedCapabilities: [
      'Audit practice profile and license details',
      'Read-only oversight scope preferences',
      'Report export formatting defaults',
      'Session and notification settings',
    ],
  },
]
