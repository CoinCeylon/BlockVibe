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

export type BackendExtractionStatus =
  | 'processing'
  | 'extracted'
  | 'needs_review'
  | 'failed'

export type BackendExtractionReviewStatus = 'pending' | 'reviewed'

export interface ExtractionStartRequestDto {
  expected_updated_at: string
}

export interface AiExtractionItemDto {
  description: string | null
  quantity: number | null
  unit_price_minor: number | null
  line_total_minor: number | null
  specifications: Record<string, unknown> | null
  brand: string | null
  model: string | null
  warranty_months: number | null
}

export interface AiValidationErrorDto {
  field: string
  code: string
  message: string
}

export interface AiExtractionResultDto {
  schema_version: '1.0'
  quotation_id: string
  tender_id: string
  supplier_name: string | null
  quotation_reference: string | null
  quotation_date: string | null
  currency: 'LKR' | null
  items: AiExtractionItemDto[] | null
  subtotal_minor: number | null
  tax_minor: number | null
  discount_minor: number | null
  total_price_minor: number | null
  delivery_days: number | null
  valid_until: string | null
  payment_terms: string | null
  extraction_confidence: number | null
  validation_errors: AiValidationErrorDto[]
  extraction_status: 'extracted' | 'needs_review' | 'failed'
}

export interface ExtractionAttemptResponseDto {
  extraction_id: string
  document_id: string
  quotation_id: string
  extraction_status: BackendExtractionStatus
  review_status: BackendExtractionReviewStatus
  result: AiExtractionResultDto | null
  processing_time_ms: number | null
  error_code: string | null
  completed_at: string | null
}

export interface QuotationConfirmRequestDto {
  expected_updated_at: string
  document_id: string
  extraction_id: string
  acknowledged: true
}

export interface QuotationConfirmationResponseDto {
  quotation_id: string
  document_id: string
  extraction_id: string
  confirmed_by: string
  confirmed_at: string
  quotation_updated_at: string
  status: string
  is_confirmed: boolean
}

export type BackendSubmissionState =
  | 'NOT_STARTED'
  | 'PENDING'
  | 'RECONCILIATION_REQUIRED'
  | 'ACCEPTED'
  | 'EXPIRED'
  | 'INCONSISTENT'

export interface QuotationSubmitRequestDto {
  expected_updated_at: string
}

export interface QuotationSubmissionStatusResponseDto {
  quotation_id: string
  tender_id: string
  status: BackendQuotationStatus | string
  submission_state: BackendSubmissionState
  is_confirmed: boolean
  deadline_passed: boolean
  quotation_updated_at: string
  bid_commitment: string | null
  submission_sequence: number | null
  submitted_at: string | null
  cardano_tx_id: string | null
  confirmations: number | null
  explorer_url: string | null
}
