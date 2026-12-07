export type BackendQuotationStatus = 'draft' | 'accepted' | 'cancelled'

export type BackendQuotationSpecValue = string | number | boolean

export interface QuotationCreateRequestDto {
  tender_id: string
}

export interface QuotationItemEditRequestDto {
  tender_item_id: string | null
  description: string | null
  quantity: number | null
  unit_price_minor: number | null
  line_total_minor: number | null
  specifications: Record<string, BackendQuotationSpecValue>
  brand: string | null
  model: string | null
  warranty_months: number | null
}

export interface QuotationEditRequestDto {
  expected_updated_at: string
  supplier_name: string | null
  quotation_reference: string | null
  quotation_date: string | null
  subtotal_minor: number | null
  tax_minor: number | null
  discount_minor: number | null
  total_price_minor: number | null
  delivery_days: number | null
  valid_until: string | null
  payment_terms: string | null
  items: QuotationItemEditRequestDto[]
}

export interface QuotationItemResponseDto {
  id: string
  tender_item_id: string | null
  position: number
  description: string | null
  quantity: number | null
  unit_price_minor: number | null
  line_total_minor: number | null
  specifications: Record<string, unknown>
  brand: string | null
  model: string | null
  warranty_months: number | null
}

export interface QuotationSummaryResponseDto {
  id: string
  tender_id: string
  supplier_organization_id: string
  quotation_reference: string | null
  supplier_name: string | null
  currency: 'LKR'
  total_price_minor: number | null
  status: BackendQuotationStatus
  created_at: string
  updated_at: string
  submitted_at: string | null
  confirmed_by?: string | null
}

export interface QuotationDetailResponseDto extends QuotationSummaryResponseDto {
  schema_version: string
  quotation_date: string | null
  subtotal_minor: number | null
  tax_minor: number | null
  discount_minor: number | null
  delivery_days: number | null
  valid_until: string | null
  payment_terms: string | null
  submission_sequence: number | null
  items: QuotationItemResponseDto[]
}

export interface QuotationListQueryParams {
  limit?: number
  offset?: number
}

export interface QuotationDocumentResponseDto {
  id: string
  quotation_id: string
  original_filename: string
  content_type: 'application/pdf'
  file_size_bytes: number
  document_hash: string
  created_at: string
}

export interface QuotationDocumentUploadResponseDto {
  document: QuotationDocumentResponseDto
  quotation_updated_at: string
}
