export type SearchResultCategory =
  | 'Tender'
  | 'Quotation'
  | 'Contract'
  | 'Delivery'
  | 'Escrow'
  | 'Audit'

export interface WorkspaceSearchResult {
  id: string
  category: SearchResultCategory
  title: string
  subtitle: string
  href: string
  badgeText?: string
}
