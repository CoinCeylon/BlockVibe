import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Lock,
  RefreshCw,
} from 'lucide-react'
import { useAuth } from '../../../hooks/useAuth'
import { useDocumentExtractions } from '../../../hooks/useDocumentExtractions'
import { useQuotationDocuments } from '../../../hooks/useQuotationDocuments'
import type {
  QuotationBackendDocumentRecord,
  QuotationConfirmationResult,
  QuotationExtractionResult,
  QuotationRecord,
} from '../../../types/quotation'
import type { Tender } from '../../../types/tender'
import {
  formatDocumentByteSize,
  MAX_QUOTATION_DOCUMENTS,
  MAX_QUOTATION_PDF_BYTES,
} from '../../../utils/quotationDocumentValidation'
import { getDocumentExtractionEligibility } from '../../../utils/quotationExtraction'
import {
  formatNullableIsoTimestamp,
  getIntegrationQuotationDocumentUploadEligibility,
  getIntegrationQuotationEditEligibility,
} from '../../../utils/quotationMappers'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardTitle,
  FileUpload,
  Spinner,
} from '../../ui'
import { DocumentExtractionSection } from './DocumentExtractionSection'
import { IntegrationQuotationConfirmationPanel } from './IntegrationQuotationConfirmationPanel'

export interface IntegrationQuotationDocumentsPanelProps {
  quotation: QuotationRecord
  linkedTender: Tender | null
  expectedUpdatedAtOverride?: string
  hasUnsavedEdits?: boolean
  onRevisionUpdated?: (
    quotationUpdatedAt: string,
    uploadedDoc: QuotationBackendDocumentRecord,
  ) => void
  onQuotationRefreshedAfterConflict?: (latest: QuotationRecord) => void
  onApplyExtractionToDraft?: (result: QuotationExtractionResult) => void
  onConfirmed?: (result: QuotationConfirmationResult) => void
}

export function IntegrationQuotationDocumentsPanel({
  quotation,
  linkedTender,
  expectedUpdatedAtOverride,
  hasUnsavedEdits = false,
  onRevisionUpdated,
  onQuotationRefreshedAfterConflict,
  onApplyExtractionToDraft,
  onConfirmed,
}: IntegrationQuotationDocumentsPanelProps) {
  const { user, activeOrganization } = useAuth()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const {
    documents,
    isLoading,
    loadError,
    isUploading,
    uploadProgressPercent,
    uploadError,
    uploadSuccessMessage,
    conflictState,
    clearConflict,
    refreshDocuments,
    uploadPdf,
  } = useQuotationDocuments(quotation.id, {
    onRevisionUpdated,
    onQuotationRefreshedAfterConflict,
  })

  const effectiveQuotation: QuotationRecord = expectedUpdatedAtOverride
    ? {
        ...quotation,
        updatedAt: expectedUpdatedAtOverride,
        rawUpdatedAt: expectedUpdatedAtOverride,
      }
    : quotation

  const {
    attemptsByDocId,
    loadingDocIds,
    loadErrorByDocId,
    extractingDocId,
    extractErrorByDocId,
    conflictState: extractionConflictState,
    clearConflict: clearExtractionConflict,
    refreshDocumentExtractions,
    triggerExtraction,
  } = useDocumentExtractions(quotation.id, documents, {
    quotation: effectiveQuotation,
    linkedTender,
    onQuotationRefreshedAfterConflict,
  })

  const uploadEligibility = getIntegrationQuotationDocumentUploadEligibility(
    effectiveQuotation,
    linkedTender,
    documents.length,
    {
      activeRole,
      activeOrganizationId: activeOrgId,
    },
  )

  const editEligibility = getIntegrationQuotationEditEligibility(
    effectiveQuotation,
    linkedTender,
    {
      activeRole,
      activeOrganizationId: activeOrgId,
    },
  )

  const handleFilesSelected = (files: File[]) => {
    const selected = files[0]
    if (!selected || isUploading) return
    void uploadPdf(
      selected,
      effectiveQuotation.rawUpdatedAt ?? effectiveQuotation.updatedAt,
    )
  }

  return (
    <div className="space-y-6">
    <Card variant="default" padding="md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <CardHeader className="mb-0">
            <CardTitle>
              Private Quotation PDFs ({documents.length}/{MAX_QUOTATION_DOCUMENTS})
            </CardTitle>
          </CardHeader>
          <Badge variant="blue" size="sm">
            SHA-256 Verified Metadata
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isLoading || isUploading}
            onClick={() => void refreshDocuments()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Refresh List
          </Button>
        </div>
      </div>

      <p className="mb-4 text-xs text-[#64748B]">
        PDFs upload to backend private storage via{' '}
        <span className="font-mono">
          POST /api/v1/quotations/{quotation.id}/documents
        </span>
        . Maximum 20 MiB per PDF and {MAX_QUOTATION_DOCUMENTS} documents per quotation. Uploaded files cannot be overwritten or deleted, and private storage paths remain hidden.
      </p>

      {(conflictState || extractionConflictState) && (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                {(conflictState ?? extractionConflictState)?.kind === 'stale_revision'
                  ? 'Quotation Revision Changed — Latest State Reloaded'
                  : 'Action Blocked (HTTP 409 Conflict)'}
              </p>
              <p className="mt-0.5">
                {(conflictState ?? extractionConflictState)?.message}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              clearConflict()
              clearExtractionConflict()
            }}
          >
            Dismiss
          </Button>
        </div>
      )}

      {uploadError && !conflictState && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{uploadError}</span>
        </div>
      )}

      {uploadSuccessMessage && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{uploadSuccessMessage}</span>
        </div>
      )}

      {isUploading && (
        <div className="mb-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
          <div className="flex items-center justify-between font-medium text-[#0F172A]">
            <span>Uploading PDF document to private storage...</span>
            <span>{uploadProgressPercent ?? 0}%</span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={uploadProgressPercent ?? 0}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200"
          >
            <div
              className="h-full bg-[#10B981] transition-all duration-150"
              style={{ width: `${uploadProgressPercent ?? 0}%` }}
            />
          </div>
        </div>
      )}

      {uploadEligibility.uploadable ? (
        <div className="mb-5">
          <FileUpload
            items={[]}
            acceptedTypes={['application/pdf']}
            allowedExtensions={['.pdf']}
            acceptAttribute=".pdf,application/pdf"
            maxSizeBytes={MAX_QUOTATION_PDF_BYTES}
            multiple={false}
            disabled={isUploading}
            dropzoneTitle="Select or drop a single quotation PDF"
            dropzoneSubtitle="Only application/pdf files up to 20 MiB (5 documents max per quotation)"
            browseLabel={isUploading ? 'Uploading PDF...' : 'Select PDF Document'}
            onFilesAccepted={handleFilesSelected}
            onRemoveItem={() => undefined}
            helperText="Each upload atomically records SHA-256 metadata and advances your quotation's server revision timestamp."
          />
        </div>
      ) : (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            PDF upload disabled:{' '}
            {uploadEligibility.reason ??
              'Quotation is locked or linked tender is unavailable.'}
          </span>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Unable to load document list: {loadError}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center gap-2.5 py-4 text-xs text-[#64748B]">
          <Spinner size="sm" label="Loading quotation PDF documents" />
          <span>Loading quotation documents...</span>
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-5 text-center text-xs text-[#64748B]">
          No PDF documents uploaded for this quotation yet.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {documents.map((doc) => {
            const docAttempts = attemptsByDocId[doc.id] ?? []
            const docExtractEligibility = getDocumentExtractionEligibility({
              quotation: effectiveQuotation,
              linkedTender,
              attempts: docAttempts,
              activeRole,
              activeOrganizationId: activeOrgId,
            })

            return (
              <li
                key={doc.id}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-[#10B981]">
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#0F172A]">
                        {doc.originalFilename}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">
                        {doc.contentType} ·{' '}
                        {formatDocumentByteSize(doc.fileSizeBytes)} · Uploaded{' '}
                        {formatNullableIsoTimestamp(doc.createdAt, 'Not recorded')}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-[#64748B] break-all">
                        SHA-256: {doc.documentHash}
                      </p>
                    </div>
                  </div>

                  <Badge variant="emerald" size="sm">
                    Private Storage Recorded
                  </Badge>
                </div>

                <DocumentExtractionSection
                  quotationId={quotation.id}
                  attempts={docAttempts}
                  isLoadingHistory={Boolean(loadingDocIds[doc.id])}
                  loadError={loadErrorByDocId[doc.id] ?? null}
                  isExtractingThisDoc={extractingDocId === doc.id}
                  anyExtractionInFlight={extractingDocId !== null}
                  extractError={extractErrorByDocId[doc.id] ?? null}
                  eligibility={docExtractEligibility}
                  canEditDraftInParent={editEligibility.editable}
                  onTriggerExtraction={() =>
                    void triggerExtraction(
                      doc.id,
                      effectiveQuotation.rawUpdatedAt ??
                        effectiveQuotation.updatedAt,
                    )
                  }
                  onRefreshHistory={() =>
                    void refreshDocumentExtractions(doc.id)
                  }
                  onApplyToEditForm={onApplyExtractionToDraft}
                />
              </li>
            )
          })}
        </ul>
      )}
    </Card>

    <IntegrationQuotationConfirmationPanel
      quotation={effectiveQuotation}
      linkedTender={linkedTender}
      documents={documents}
      attemptsByDocId={attemptsByDocId}
      hasUnsavedEdits={hasUnsavedEdits}
      onConfirmed={(result) => {
        onConfirmed?.(result)
        void refreshDocumentExtractions(result.documentId)
      }}
      onQuotationRefreshedAfterConflict={onQuotationRefreshedAfterConflict}
    />
    </div>
  )
}
