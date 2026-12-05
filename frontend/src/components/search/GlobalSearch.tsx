import { Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  getAuditorProcurementDetailsRoute,
  getBuyerDeliveryDetailsRoute,
  getBuyerEscrowDetailsRoute,
  getBuyerQuotationDetailsRoute,
  getBuyerTenderDetailsRoute,
  getSupplierContractDetailsRoute,
  getSupplierDeliveryDetailsRoute,
  getSupplierPaymentDetailsRoute,
  getSupplierQuotationDetailsRoute,
  getSupplierTenderDetailsRoute,
} from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { getProcurementStoreState } from '../../services/mockProcurementStore'
import type { WorkspaceSearchResult } from '../../types/search'
import { SearchResults } from './SearchResults'

export function GlobalSearch() {
  const { user } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEscapeKey(open, () => setOpen(false))

  useEffect(() => {
    if (!open) return
    const onMouseDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [open])

  const results = useMemo<WorkspaceSearchResult[]>(() => {
    if (isIntegrationMode || !user || query.trim().length < 2) {
      return []
    }
    const q = query.trim().toLowerCase()
    const state = getProcurementStoreState()
    const hits: WorkspaceSearchResult[] = []

    if (user.role === 'buyer') {
      for (const t of state.tenders) {
        if (
          t.reference.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q)
        ) {
          hits.push({
            id: t.id,
            category: 'Tender',
            title: `${t.reference} — ${t.title}`,
            subtitle: t.organizationName,
            href: getBuyerTenderDetailsRoute(t.id),
            badgeText: t.status,
          })
        }
      }
      for (const quote of state.quotations) {
        if (quote.status === 'Draft' || quote.status === 'Withdrawn') continue
        if (
          quote.quotationReference.toLowerCase().includes(q) ||
          quote.tenderReference.toLowerCase().includes(q)
        ) {
          hits.push({
            id: quote.id,
            category: 'Quotation',
            title: `${quote.quotationReference} (${quote.submissionReference})`,
            subtitle: quote.tenderTitle,
            href: getBuyerQuotationDetailsRoute(quote.id),
            badgeText: quote.status,
          })
        }
      }
      for (const esc of state.escrows) {
        if (
          esc.escrowReference.toLowerCase().includes(q) ||
          esc.contractReference.toLowerCase().includes(q) ||
          esc.tenderTitle.toLowerCase().includes(q)
        ) {
          hits.push({
            id: esc.id,
            category: 'Escrow',
            title: `${esc.escrowReference} — ${esc.tenderTitle}`,
            subtitle: esc.supplierName,
            href: getBuyerEscrowDetailsRoute(esc.id),
            badgeText: esc.status,
          })
        }
      }
      for (const del of state.deliveries) {
        if (
          del.deliveryReference.toLowerCase().includes(q) ||
          del.contractReference.toLowerCase().includes(q) ||
          del.tenderTitle.toLowerCase().includes(q)
        ) {
          hits.push({
            id: del.id,
            category: 'Delivery',
            title: `${del.deliveryReference} — ${del.tenderTitle}`,
            subtitle: del.supplierName,
            href: getBuyerDeliveryDetailsRoute(del.id),
            badgeText: del.status,
          })
        }
      }
    } else if (user.role === 'supplier') {
      for (const t of state.tenders) {
        if (t.status !== 'Open') continue
        if (
          t.reference.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q)
        ) {
          hits.push({
            id: t.id,
            category: 'Tender',
            title: `${t.reference} — ${t.title}`,
            subtitle: t.organizationName,
            href: getSupplierTenderDetailsRoute(t.id),
            badgeText: t.status,
          })
        }
      }
      for (const quote of state.quotations) {
        if (quote.supplierId !== user.id) continue
        if (
          quote.quotationReference.toLowerCase().includes(q) ||
          quote.tenderTitle.toLowerCase().includes(q)
        ) {
          hits.push({
            id: quote.id,
            category: 'Quotation',
            title: `${quote.quotationReference} — ${quote.tenderTitle}`,
            subtitle: quote.tenderReference,
            href: getSupplierQuotationDetailsRoute(quote.id),
            badgeText: quote.status,
          })
        }
      }
      for (const del of state.deliveries) {
        if (del.supplierId !== user.id) continue
        if (
          del.deliveryReference.toLowerCase().includes(q) ||
          del.contractReference.toLowerCase().includes(q) ||
          del.tenderTitle.toLowerCase().includes(q)
        ) {
          hits.push({
            id: del.id,
            category: 'Delivery',
            title: `${del.deliveryReference} — ${del.tenderTitle}`,
            subtitle: del.purchasingOrganization,
            href: getSupplierDeliveryDetailsRoute(del.id),
            badgeText: del.status,
          })
          hits.push({
            id: `ctr-${del.contractId}`,
            category: 'Contract',
            title: `${del.contractReference} — ${del.tenderTitle}`,
            subtitle: del.purchasingOrganization,
            href: getSupplierContractDetailsRoute(del.contractId),
          })
        }
      }
      for (const esc of state.escrows) {
        if (esc.supplierId !== user.id) continue
        if (
          esc.escrowReference.toLowerCase().includes(q) ||
          esc.tenderTitle.toLowerCase().includes(q)
        ) {
          hits.push({
            id: esc.id,
            category: 'Escrow',
            title: `${esc.escrowReference} — ${esc.tenderTitle}`,
            subtitle: esc.purchasingOrganization,
            href: getSupplierPaymentDetailsRoute(esc.id),
            badgeText: esc.status,
          })
        }
      }
    } else if (user.role === 'auditor') {
      for (const t of state.tenders) {
        if (
          t.reference.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q)
        ) {
          hits.push({
            id: t.id,
            category: 'Audit',
            title: `${t.reference} — ${t.title}`,
            subtitle: t.organizationName,
            href: getAuditorProcurementDetailsRoute(t.id),
            badgeText: t.status,
          })
        }
      }
    }

    return hits.slice(0, 8)
  }, [isIntegrationMode, user, query])

  return (
    <div ref={containerRef} className="relative hidden xl:block">
      <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs focus-within:border-[#10B981] focus-within:bg-white">
        <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          aria-label="Search workspace records"
          placeholder="Search tenders, escrows, deliveries..."
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          className="w-52 bg-transparent text-xs text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search query"
            onClick={() => setQuery('')}
            className="text-slate-400 hover:text-[#0F172A]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-96 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xl">
          <SearchResults
            query={query}
            results={results}
            isIntegrationMode={isIntegrationMode}
            onSelect={() => {
              setOpen(false)
              setQuery('')
            }}
          />
        </div>
      ) : null}
    </div>
  )
}
