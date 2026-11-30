import type { LucideIcon } from 'lucide-react'

export type UserRole = 'buyer' | 'supplier' | 'auditor'

export type StatusKind =
  | 'open'
  | 'evaluating'
  | 'awarded'
  | 'closed'
  | 'draft'
  | 'zk-verified'
  | 'pending-proof'
  | 'escrow-locked'
  | 'escrow-funded'
  | 'released'
  | 'ai-checked'

export interface NavLinkItem {
  label: string
  href: string
  isExternal?: boolean
}

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface IconFeature {
  id: string
  title: string
  description: string
  icon: LucideIcon
}
