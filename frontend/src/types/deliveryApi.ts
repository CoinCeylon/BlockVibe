export type BackendDeliveryStatus = 'submitted' | 'accepted' | 'rejected'

export type BackendInspectionDecision = 'accepted' | 'rejected'

export interface ContractDeliveryItemRequestDto {
  tender_item_id: string
  quantity: number
}

export interface ContractDeliveryCreateRequestDto {
  delivery_reference: string
  delivery_date: string
  delivered_items: ContractDeliveryItemRequestDto[]
  notes?: string | null
}

export interface ContractDeliveryItemResponseDto {
  tender_item_id: string
  quantity: number
  required_quantity?: number | null
}

export interface ContractDeliveryResponseDto {
  delivery_id: string
  contract_id: string
  tender_id: string | null
  supplier_organization_id: string | null
  delivery_reference: string
  delivery_date: string
  delivered_items: ContractDeliveryItemResponseDto[]
  notes: string | null
  status: BackendDeliveryStatus | string
  contract_status: string | null
  escrow_release_eligible: boolean
  submitted_at: string | null
  updated_at: string | null
}

export interface DeliveryInspectItemRequestDto {
  tender_item_id: string
  quantity_accepted: number
  passed: boolean
}

export interface DeliveryInspectRequestDto {
  decision: BackendInspectionDecision
  inspection_results: DeliveryInspectItemRequestDto[]
  notes?: string | null
}

export interface DeliveryInspectionItemResponseDto {
  tender_item_id: string
  quantity_accepted: number
  passed: boolean
}

export interface DeliveryInspectionResponseDto {
  inspection_id: string | null
  delivery_id: string
  contract_id: string
  decision: BackendInspectionDecision | string | null
  status: BackendDeliveryStatus | string
  inspection_results: DeliveryInspectionItemResponseDto[]
  notes: string | null
  contract_status: string | null
  escrow_release_eligible: boolean
  inspected_at: string | null
  inspected_by: string | null
}
