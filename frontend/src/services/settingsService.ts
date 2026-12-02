import { isIntegrationMode } from '../config/featureFlags'
import type { AuthUser } from '../types/auth'
import type { UserRole } from '../types/common'
import type { UserSettingsBundle } from '../types/settings'

const SETTINGS_STORAGE_KEY = 'fairtender_demo_workspace_settings_v1'

export function createDefaultSettingsForUser(
  role: UserRole,
  user: AuthUser | null,
): UserSettingsBundle {
  const integrationMode = isIntegrationMode()

  return {
    userId: user?.id ?? `demo-${role}-001`,
    role,
    account: {
      fullName:
        user?.fullName ??
        (integrationMode
          ? ''
          : `${role[0].toUpperCase()}${role.slice(1)} User`),
      email: user?.email ?? (integrationMode ? '' : `${role}@fairtender.demo`),
      phone: user?.phone ?? (integrationMode ? '' : '+94 11 269 0000'),
      jobTitle: integrationMode
        ? role === 'buyer'
          ? 'Buyer Member'
          : role === 'supplier'
            ? 'Supplier Member'
            : 'Auditor Member'
        : role === 'buyer'
          ? 'Procurement Officer'
          : role === 'supplier'
            ? 'Authorized Bid Representative'
            : 'Independent Oversight Auditor',
    },
    organization: {
      organizationName:
        user?.organizationName ?? (integrationMode ? '' : 'Demo University'),
      organizationType:
        user?.organizationType ??
        (integrationMode ? '' : 'Higher Education Institution'),
      registrationNumber: user?.registrationNumber ?? '',
      address:
        user?.organizationAddress ?? (integrationMode ? '' : 'Colombo, Sri Lanka'),
      country: user?.country ?? (integrationMode ? '' : 'Sri Lanka'),
    },
    procurement: {
      defaultCurrency: 'LKR',
      defaultEvaluationMethod: 'Lowest Qualified Price',
      defaultMinWarrantyYears: 2,
      defaultMaxDeliveryDays: 14,
      requireMidnightVerification: true,
      requireHumanAiReview: true,
    },
    credentials: {
      preferredWalletProvider: 'demo',
      preferredNetwork: 'Demo Mode',
      zkCredentialIssuerLabel: 'Registrar / Tax Authority (Demo)',
    },
    notifications: {
      tenderDeadlineAlerts: true,
      quotationReceivedAlerts: true,
      verificationStatusAlerts: true,
      deliveryInspectionAlerts: true,
      escrowSettlementAlerts: true,
    },
    reports: {
      defaultExportFormat: 'PDF',
      includeTimelineInReports: true,
      includeDisclosureNotice: true,
      reportHeaderLabel: 'FairTender Procurement Assurance Report',
    },
    updatedAt: new Date().toISOString(),
  }
}

function getStorageKeyForRole(role: UserRole): string {
  return `${SETTINGS_STORAGE_KEY}_${role}`
}

export function loadWorkspaceSettings(
  role: UserRole,
  user: AuthUser | null,
): UserSettingsBundle {
  const defaults = createDefaultSettingsForUser(role, user)
  if (isIntegrationMode()) {
    return defaults
  }
  try {
    const raw = window.localStorage.getItem(getStorageKeyForRole(role))
    if (!raw) return defaults
    const parsed = JSON.parse(raw) as Partial<UserSettingsBundle>
    return {
      ...defaults,
      ...parsed,
      role,
      account: { ...defaults.account, ...(parsed.account ?? {}) },
      organization: { ...defaults.organization, ...(parsed.organization ?? {}) },
      procurement: { ...defaults.procurement, ...(parsed.procurement ?? {}) },
      credentials: { ...defaults.credentials, ...(parsed.credentials ?? {}) },
      notifications: { ...defaults.notifications, ...(parsed.notifications ?? {}) },
      reports: { ...defaults.reports, ...(parsed.reports ?? {}) },
    }
  } catch {
    return defaults
  }
}

export async function saveWorkspaceSettings(
  record: UserSettingsBundle,
): Promise<UserSettingsBundle> {
  const next: UserSettingsBundle = {
    ...record,
    updatedAt: new Date().toISOString(),
  }
  if (!isIntegrationMode()) {
    try {
      window.localStorage.setItem(
        getStorageKeyForRole(record.role),
        JSON.stringify(next),
      )
    } catch {
      // Ignore storage errors
    }
  }
  return next
}

export async function resetWorkspaceSettings(
  role: UserRole,
  user: AuthUser | null,
): Promise<UserSettingsBundle> {
  const defaults = createDefaultSettingsForUser(role, user)
  if (!isIntegrationMode()) {
    try {
      window.localStorage.removeItem(getStorageKeyForRole(role))
    } catch {
      // Ignore storage errors
    }
  }
  return defaults
}
