import type { UserRole } from './common'
import type { CardanoNetwork, WalletProviderId } from './wallet'

export interface AccountSettingsState {
  fullName: string
  email: string
  phone: string
  jobTitle: string
}

export interface OrganizationSettingsState {
  organizationName: string
  organizationType: string
  registrationNumber: string
  address: string
  country: string
}

export interface ProcurementPreferencesState {
  defaultCurrency: 'LKR'
  defaultEvaluationMethod: 'Lowest Qualified Price'
  defaultMinWarrantyYears: number
  defaultMaxDeliveryDays: number
  requireMidnightVerification: boolean
  requireHumanAiReview: boolean
}

export interface CredentialSettingsState {
  preferredWalletProvider: WalletProviderId
  preferredNetwork: CardanoNetwork
  zkCredentialIssuerLabel: string
}

export interface NotificationPreferencesState {
  tenderDeadlineAlerts: boolean
  quotationReceivedAlerts: boolean
  verificationStatusAlerts: boolean
  deliveryInspectionAlerts: boolean
  escrowSettlementAlerts: boolean
}

export interface ReportPreferencesState {
  defaultExportFormat: 'PDF' | 'CSV'
  includeTimelineInReports: boolean
  includeDisclosureNotice: boolean
  reportHeaderLabel: string
}

export interface UserSettingsBundle {
  userId: string
  role: UserRole
  account: AccountSettingsState
  organization: OrganizationSettingsState
  procurement: ProcurementPreferencesState
  credentials: CredentialSettingsState
  notifications: NotificationPreferencesState
  reports: ReportPreferencesState
  updatedAt: string
}
