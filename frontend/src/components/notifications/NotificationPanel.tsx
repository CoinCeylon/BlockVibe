import { useMemo, useState } from 'react'
import {
  getAuditorProcurementDetailsRoute,
  getBuyerDeliveryInspectionRoute,
  getBuyerEscrowDetailsRoute,
  getSupplierDeliveryDetailsRoute,
  getSupplierPaymentDetailsRoute,
} from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { getProcurementStoreState } from '../../services/mockProcurementStore'
import type { WorkspaceNotificationItem } from '../../types/notification'
import { Badge } from '../ui/Badge'
import { NotificationItem } from './NotificationItem'

interface NotificationPanelProps {
  onClose: () => void
}

export function NotificationPanel({ onClose }: NotificationPanelProps) {
  const { user } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const [readIds, setReadIds] = useState<string[]>([])

  const items = useMemo<WorkspaceNotificationItem[]>(() => {
    if (isIntegrationMode || !user) return []
    const state = getProcurementStoreState()
    const list: WorkspaceNotificationItem[] = []

    if (user.role === 'buyer') {
      for (const del of state.deliveries) {
        if (
          ['Submitted', 'Awaiting Inspection', 'Under Inspection'].includes(
            del.status,
          )
        ) {
          list.push({
            id: `noti-del-${del.id}`,
            title: `Delivery Awaiting Inspection (${del.deliveryReference})`,
            description: `${del.supplierName} submitted delivery for ${del.tenderReference}.`,
            timestamp: del.updatedAt,
            href: getBuyerDeliveryInspectionRoute(del.id),
            severity: 'action',
            read: readIds.includes(`noti-del-${del.id}`),
          })
        }
      }
      for (const esc of state.escrows) {
        if (esc.status === 'Awaiting Funding') {
          list.push({
            id: `noti-esc-${esc.id}`,
            title: `Escrow Funding Pending (${esc.escrowReference})`,
            description: `${esc.tenderTitle} awaits buyer escrow funding.`,
            timestamp: esc.updatedAt,
            href: getBuyerEscrowDetailsRoute(esc.id),
            severity: 'warning',
            read: readIds.includes(`noti-esc-${esc.id}`),
          })
        }
      }
    } else if (user.role === 'supplier') {
      for (const del of state.deliveries) {
        if (del.supplierId !== user.id) continue
        if (
          del.status === 'Awaiting Preparation' ||
          del.status === 'Rejected' ||
          del.status === 'Correction Required'
        ) {
          list.push({
            id: `noti-sdel-${del.id}`,
            title: `${del.deliveryReference}: ${del.status}`,
            description:
              del.rejectionReason || `Prepare delivery for ${del.contractReference}.`,
            timestamp: del.updatedAt,
            href: getSupplierDeliveryDetailsRoute(del.id),
            severity: del.status === 'Awaiting Preparation' ? 'action' : 'warning',
            read: readIds.includes(`noti-sdel-${del.id}`),
          })
        }
      }
      for (const esc of state.escrows) {
        if (esc.supplierId !== user.id) continue
        if (esc.status === 'Funded' || esc.status === 'Released') {
          list.push({
            id: `noti-sesc-${esc.id}`,
            title: `Escrow ${esc.status} (${esc.escrowReference})`,
            description: `${esc.tenderTitle} — ${esc.settlementAmountTada} ADA on Cardano Preprod`,
            timestamp: esc.updatedAt,
            href: getSupplierPaymentDetailsRoute(esc.id),
            severity: 'success',
            read: readIds.includes(`noti-sesc-${esc.id}`),
          })
        }
      }
    } else if (user.role === 'auditor') {
      for (const t of state.tenders.slice(0, 4)) {
        list.push({
          id: `noti-aud-${t.id}`,
          title: `${t.reference} — ${t.status}`,
          description: t.title,
          timestamp: t.updatedAt,
          href: getAuditorProcurementDetailsRoute(t.id),
          severity: 'info',
          read: readIds.includes(`noti-aud-${t.id}`),
        })
      }
    }

    return list.slice(0, 6)
  }, [isIntegrationMode, user, readIds])

  const markReadAndClose = (id: string) => {
    setReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]))
    onClose()
  }

  return (
    <div className="absolute right-0 z-50 mt-2 w-80 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xl">
      <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
        <p className="text-sm font-semibold text-[#0F172A]">Notifications</p>
        <Badge variant={isIntegrationMode ? 'blue' : 'neutral'} size="sm">
          {isIntegrationMode ? 'Integration Mode' : 'Demo Feed'}
        </Badge>
      </div>

      {isIntegrationMode ? (
        <p className="mt-3 text-xs leading-relaxed text-[#64748B]">
          Live backend notification streaming is not connected yet in
          Integration Mode.
        </p>
      ) : items.length === 0 ? (
        <p className="mt-3 text-xs leading-relaxed text-[#64748B]">
          All caught up. New alerts will appear here after tender, delivery, or
          escrow activity.
        </p>
      ) : (
        <div className="mt-3 space-y-2">
          {items.map((item) => (
            <NotificationItem
              key={item.id}
              item={item}
              onNavigate={markReadAndClose}
            />
          ))}
        </div>
      )}
    </div>
  )
}
