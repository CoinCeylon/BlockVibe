import type { ProcurementCategory } from './procurement'

export type CredentialVerificationState =
  | 'Self-Declared'
  | 'Documents Provided'
  | 'Pending Verification'
  | 'Verified'

export interface SupplierCredentialItem {
  id: string
  name: string
  issuer: string
  documentReference?: string
  status: CredentialVerificationState
}

export interface SupplierProfile {
  supplierId: string
  organizationName: string
  businessCategory: ProcurementCategory
  registrationNumber: string
  address: string
  country: string
  contactPerson: string
  contactEmail: string
  contactPhone: string
  yearsExperience: number
  productCategories: ProcurementCategory[]
  credentials: SupplierCredentialItem[]
  updatedAt: string
}
