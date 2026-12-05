import type { AuthUser } from '../types/auth'
import type { SupplierProfile } from '../types/supplier'
import {
  getProcurementStoreState,
  updateProcurementStoreState,
} from './mockProcurementStore'

function simulateDelay(ms = 160): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function buildDefaultProfileFromUser(user: AuthUser): SupplierProfile {
  return {
    supplierId: user.id,
    organizationName: user.organizationName,
    businessCategory: 'IT Equipment',
    registrationNumber: user.registrationNumber ?? '',
    address: user.organizationAddress,
    country: user.country,
    contactPerson: user.fullName,
    contactEmail: user.email,
    contactPhone: user.phone,
    yearsExperience: 2,
    productCategories: ['IT Equipment'],
    credentials: [
      {
        id: `cred-${user.id}-1`,
        name: 'Business Registration Declaration',
        issuer: 'Self-Declared Supplier Statement',
        documentReference: user.registrationNumber || undefined,
        status: user.registrationNumber ? 'Documents Provided' : 'Self-Declared',
      },
    ],
    updatedAt: new Date().toISOString(),
  }
}

export async function getSupplierProfile(
  user: AuthUser,
): Promise<SupplierProfile> {
  await simulateDelay(140)
  const { supplierProfiles } = getProcurementStoreState()
  const existing = supplierProfiles[user.id]
  if (existing) {
    return existing
  }

  const created = buildDefaultProfileFromUser(user)
  updateProcurementStoreState((prev) => ({
    ...prev,
    supplierProfiles: {
      ...prev.supplierProfiles,
      [user.id]: created,
    },
  }))
  return created
}

export async function updateSupplierProfile(
  profile: SupplierProfile,
): Promise<SupplierProfile> {
  await simulateDelay(200)
  const nextProfile: SupplierProfile = {
    ...profile,
    updatedAt: new Date().toISOString(),
  }

  updateProcurementStoreState((prev) => ({
    ...prev,
    supplierProfiles: {
      ...prev.supplierProfiles,
      [profile.supplierId]: nextProfile,
    },
  }))

  return nextProfile
}
