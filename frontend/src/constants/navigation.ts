import {
  Building2,
  ClipboardCheck,
  FileCheck2,
  FilePlus2,
  FileSearch,
  FileSpreadsheet,
  FolderKanban,
  LayoutDashboard,
  PackageCheck,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Truck,
  Vault,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { NavLinkItem, UserRole } from '../types/common'
import { ROUTES } from './routes'

export const NAVBAR_LINKS: NavLinkItem[] = [
  { label: 'Home', href: ROUTES.HOME },
  { label: 'Features', href: '/#features' },
  { label: 'How It Works', href: '/#how-it-works' },
  { label: 'Technology', href: '/#technology' },
]

export const FOOTER_PRODUCT_LINKS: NavLinkItem[] = [
  { label: 'Home', href: ROUTES.HOME },
  { label: 'Platform Features', href: '/#features' },
  { label: 'Procurement Workflow', href: '/#how-it-works' },
  { label: 'Target Organizations', href: '/#target-users' },
]

export const FOOTER_PORTAL_LINKS: NavLinkItem[] = [
  { label: 'Login', href: ROUTES.LOGIN },
  { label: 'Get Started', href: ROUTES.REGISTER },
  { label: 'Buyer Workspace', href: ROUTES.BUYER_DASHBOARD },
  { label: 'Supplier Workspace', href: ROUTES.SUPPLIER_DASHBOARD },
  { label: 'Auditor Workspace', href: ROUTES.AUDITOR_DASHBOARD },
]

export const GITHUB_REPOSITORY_URL = 'https://github.com/CoinCeylon/BlockVibe'

export interface SidebarNavItem {
  label: string
  href: string
  icon: LucideIcon
}

export const ROLE_SIDEBAR_NAVIGATION: Record<UserRole, SidebarNavItem[]> = {
  buyer: [
    { label: 'Dashboard', href: ROUTES.BUYER_DASHBOARD, icon: LayoutDashboard },
    { label: 'My Tenders', href: ROUTES.BUYER_TENDERS, icon: FolderKanban },
    { label: 'Create Tender', href: ROUTES.BUYER_CREATE_TENDER, icon: FilePlus2 },
    { label: 'Quotations', href: ROUTES.BUYER_QUOTATIONS, icon: FileSpreadsheet },
    { label: 'AI Document Analysis', href: ROUTES.BUYER_ANALYSIS, icon: Sparkles },
    { label: 'Supplier Verification', href: ROUTES.BUYER_VERIFICATION, icon: ShieldCheck },
    { label: 'Tender Evaluation', href: ROUTES.BUYER_EVALUATION, icon: Scale },
    { label: 'Payment Escrow', href: ROUTES.BUYER_ESCROW, icon: Vault },
    { label: 'Deliveries', href: ROUTES.BUYER_DELIVERIES, icon: Truck },
    { label: 'Audit Records', href: ROUTES.BUYER_AUDIT_RECORDS, icon: ClipboardCheck },
    { label: 'Settings', href: ROUTES.BUYER_SETTINGS, icon: Settings },
  ],
  supplier: [
    { label: 'Dashboard', href: ROUTES.SUPPLIER_DASHBOARD, icon: LayoutDashboard },
    { label: 'Browse Tenders', href: ROUTES.SUPPLIER_BROWSE_TENDERS, icon: Search },
    { label: 'My Quotations', href: ROUTES.SUPPLIER_QUOTATIONS, icon: FileSpreadsheet },
    { label: 'Supplier Profile', href: ROUTES.SUPPLIER_PROFILE, icon: Building2 },
    { label: 'Verification', href: ROUTES.SUPPLIER_VERIFICATION, icon: ShieldCheck },
    { label: 'Awarded Contracts', href: ROUTES.SUPPLIER_CONTRACTS, icon: PackageCheck },
    { label: 'Deliveries', href: ROUTES.SUPPLIER_DELIVERIES, icon: Truck },
    { label: 'Payments', href: ROUTES.SUPPLIER_PAYMENTS, icon: Wallet },
    { label: 'Settings', href: ROUTES.SUPPLIER_SETTINGS, icon: Settings },
  ],
  auditor: [
    { label: 'Dashboard', href: ROUTES.AUDITOR_DASHBOARD, icon: LayoutDashboard },
    { label: 'Procurement Records', href: ROUTES.AUDITOR_PROCUREMENT_RECORDS, icon: FileSearch },
    { label: 'Verification Records', href: ROUTES.AUDITOR_VERIFICATION_RECORDS, icon: ShieldCheck },
    { label: 'Escrow Transactions', href: ROUTES.AUDITOR_ESCROW_TRANSACTIONS, icon: Vault },
    { label: 'Audit Reports', href: ROUTES.AUDITOR_REPORTS, icon: FileCheck2 },
    { label: 'Settings', href: ROUTES.AUDITOR_SETTINGS, icon: Settings },
  ],
}
