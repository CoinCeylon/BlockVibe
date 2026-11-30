export type NotificationSeverity = 'info' | 'action' | 'success' | 'warning'

export interface WorkspaceNotificationItem {
  id: string
  title: string
  description: string
  timestamp: string
  href: string
  severity: NotificationSeverity
  read: boolean
}
