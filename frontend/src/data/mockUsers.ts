import type { AuthUser, DemoAccountPreset } from '../types/auth'
import type { SelectOption, UserRole } from '../types/common'

export const DEMO_ACCOUNT_PASSWORD = 'DemoUser2026!'

export const DEMO_USERS: Record<UserRole, AuthUser> = {
  buyer: {
    id: 'demo-buyer-001',
    fullName: 'Nadia Perera',
    email: 'buyer@fairtender.demo',
    phone: '+94 11 245 8810',
    role: 'buyer',
    organizationName: 'Colombo Institute of Technology',
    organizationType: 'University / Research Institution',
    registrationNumber: 'INST-LK-2041',
    country: 'Sri Lanka',
    organizationAddress: '120 Bauddhaloka Mawatha, Colombo 07',
    isDemoAccount: true,
    createdAt: '2026-01-15T08:00:00.000Z',
  },
  supplier: {
    id: 'demo-supplier-001',
    fullName: 'Kasun Silva',
    email: 'supplier@fairtender.demo',
    phone: '+94 11 552 3094',
    role: 'supplier',
    organizationName: 'Apex Scientific & Systems (Pvt) Ltd',
    organizationType: 'Small & Medium Enterprise (SME)',
    registrationNumber: 'PV-00291844',
    country: 'Sri Lanka',
    organizationAddress: '48 Nawala Road, Nugegoda',
    isDemoAccount: true,
    createdAt: '2026-01-18T09:30:00.000Z',
  },
  auditor: {
    id: 'demo-auditor-001',
    fullName: 'Amaya Fernando',
    email: 'auditor@fairtender.demo',
    phone: '+94 11 781 4402',
    role: 'auditor',
    organizationName: 'Civic Assurance & Audit Partners',
    organizationType: 'Independent Audit Firm',
    registrationNumber: 'AUD-CA-8812',
    country: 'Sri Lanka',
    organizationAddress: 'Level 14, World Trade Center, Colombo 01',
    isDemoAccount: true,
    createdAt: '2026-01-20T10:15:00.000Z',
  },
}

export const SECONDARY_DEMO_SUPPLIER: AuthUser = {
  id: 'demo-supplier-002',
  fullName: 'Dilshan Jayawardena',
  email: 'supplier2@fairtender.demo',
  phone: '+94 11 490 7721',
  role: 'supplier',
  organizationName: 'LankaTech Solutions (Pvt) Ltd',
  organizationType: 'Technology & Hardware Vendor',
  registrationNumber: 'PV-00314902',
  country: 'Sri Lanka',
  organizationAddress: '215 Galle Road, Colombo 04',
  isDemoAccount: true,
  createdAt: '2026-01-19T11:00:00.000Z',
}

export const ALL_DEMO_ACCOUNTS: AuthUser[] = [
  ...Object.values(DEMO_USERS),
  SECONDARY_DEMO_SUPPLIER,
]

export const DEMO_ACCOUNT_PRESETS: DemoAccountPreset[] = [
  {
    role: 'buyer',
    title: 'Buyer Demo',
    description: 'Create tenders, evaluate bids & manage escrow',
    email: DEMO_USERS.buyer.email,
    demoPasswordHint: DEMO_ACCOUNT_PASSWORD,
    organizationName: DEMO_USERS.buyer.organizationName,
  },
  {
    role: 'supplier',
    title: 'Supplier Demo',
    description: 'Apex Scientific · Browse & submit bids',
    email: DEMO_USERS.supplier.email,
    demoPasswordHint: DEMO_ACCOUNT_PASSWORD,
    organizationName: DEMO_USERS.supplier.organizationName,
  },
  {
    role: 'supplier',
    title: 'Supplier B Demo',
    description: 'LankaTech Solutions · Isolation vendor',
    email: SECONDARY_DEMO_SUPPLIER.email,
    demoPasswordHint: DEMO_ACCOUNT_PASSWORD,
    organizationName: SECONDARY_DEMO_SUPPLIER.organizationName,
  },
  {
    role: 'auditor',
    title: 'Auditor Demo',
    description: 'Inspect procurement, ZK & escrow records',
    email: DEMO_USERS.auditor.email,
    demoPasswordHint: DEMO_ACCOUNT_PASSWORD,
    organizationName: DEMO_USERS.auditor.organizationName,
  },
]

export const ORGANIZATION_TYPE_OPTIONS_BY_ROLE: Record<UserRole, SelectOption[]> = {
  buyer: [
    { value: 'Purchasing Organization / Enterprise', label: 'Purchasing Organization / Enterprise' },
    { value: 'University / Research Institution', label: 'University / Research Institution' },
    { value: 'Public Sector / Municipal Agency', label: 'Public Sector / Municipal Agency' },
    { value: 'Non-Profit / Grant Organization', label: 'Non-Profit / Grant Organization' },
  ],
  supplier: [
    { value: 'Small & Medium Enterprise (SME)', label: 'Small & Medium Enterprise (SME)' },
    { value: 'Technology & Hardware Vendor', label: 'Technology & Hardware Vendor' },
    { value: 'Manufacturing & Logistics Supplier', label: 'Manufacturing & Logistics Supplier' },
    { value: 'Professional Services Firm', label: 'Professional Services Firm' },
  ],
  auditor: [
    { value: 'Independent Audit Firm', label: 'Independent Audit Firm' },
    { value: 'Institutional Internal Audit Office', label: 'Institutional Internal Audit Office' },
    { value: 'Public Procurement Oversight Body', label: 'Public Procurement Oversight Body' },
  ],
}

export const COUNTRY_OPTIONS: SelectOption[] = [
  { value: 'Sri Lanka', label: 'Sri Lanka' },
  { value: 'Singapore', label: 'Singapore' },
  { value: 'United Kingdom', label: 'United Kingdom' },
  { value: 'United States', label: 'United States' },
  { value: 'Germany', label: 'Germany' },
  { value: 'Australia', label: 'Australia' },
  { value: 'India', label: 'India' },
  { value: 'Other', label: 'Other' },
]
