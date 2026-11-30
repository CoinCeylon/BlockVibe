import type {
  DocumentAnalysisRecord,
  DocumentAnalysisStatus,
  DocumentFinding,
  ExtractedFieldKey,
  FieldReviewStatus,
  FindingResolutionStatus,
  RequirementMatchResult,
} from '../types/analysis'
import type { TenderComparisonResult } from '../types/comparison'
import { mockAiService } from './mockAiService'

/**
 * Typed service contract for FairTender's AI Document Intelligence module.
 * Designed so the mock implementation can be swapped for live backend / AI
 * endpoints once schemas are finalized with backend and AI developers.
 */
export interface AIServiceResponse<T> {
  data: T
  isSimulatedDemo: boolean
  message?: string
}

export interface RequestAnalysisInput {
  quotationId: string
  simulateFailure?: boolean
}

export interface UpdateReviewedFieldInput {
  quotationId: string
  fieldKey: ExtractedFieldKey
  reviewedValue: string | number
  reviewStatus: FieldReviewStatus
  reviewNote?: string
}

export interface ResolveFindingInput {
  quotationId: string
  findingId: string
  resolutionStatus: FindingResolutionStatus
  resolutionNote?: string
}

export interface CompleteReviewInput {
  quotationId: string
  reviewerName: string
  reviewerNotes: string
}

export interface AIServiceAdapter {
  getAnalysisResults(
    tenderId?: string,
  ): Promise<AIServiceResponse<DocumentAnalysisRecord[]>>
  getAnalysisByQuotationId(
    quotationId: string,
  ): Promise<AIServiceResponse<DocumentAnalysisRecord | null>>
  requestAnalysis(
    input: RequestAnalysisInput,
  ): Promise<AIServiceResponse<DocumentAnalysisRecord>>
  getAnalysisStatus(
    quotationId: string,
  ): Promise<AIServiceResponse<DocumentAnalysisStatus>>
  updateReviewedField(
    input: UpdateReviewedFieldInput,
  ): Promise<AIServiceResponse<DocumentAnalysisRecord>>
  resolveFinding(
    input: ResolveFindingInput,
  ): Promise<AIServiceResponse<DocumentAnalysisRecord>>
  completeReview(
    input: CompleteReviewInput,
  ): Promise<AIServiceResponse<DocumentAnalysisRecord>>
  getDocumentFindings(
    quotationId: string,
  ): Promise<AIServiceResponse<DocumentFinding[]>>
  compareRequirements(
    tenderId: string,
    selectedQuotationIds?: string[],
  ): Promise<
    AIServiceResponse<{
      comparison: TenderComparisonResult
      matchesByQuotationId: Record<string, RequirementMatchResult[]>
    }>
  >
}

export const aiService: AIServiceAdapter = mockAiService
