import { Info } from 'lucide-react'
import { useState } from 'react'
import {
  getSessionDocumentFile,
  registerSessionDocumentFile,
  removeSessionDocumentFile,
} from '../../../services/quotationService'
import type {
  QuotationDocumentCategory,
  QuotationDocumentMetadata,
} from '../../../types/quotation'
import { FileUpload, Modal, Select } from '../../ui'

export interface DocumentUploadStepProps {
  documents: QuotationDocumentMetadata[]
  requiredSupportingDocs: string[]
  onChange: (next: QuotationDocumentMetadata[]) => void
}

const DOC_CATEGORIES: Array<{ value: QuotationDocumentCategory; label: string }> = [
  { value: 'Quotation PDF', label: 'Quotation PDF' },
  {
    value: 'Business Registration Certificate',
    label: 'Business Registration Certificate',
  },
  {
    value: 'Product Specification Document',
    label: 'Product Specification Document',
  },
  { value: 'Warranty Document', label: 'Warranty Document' },
  { value: 'Certification Document', label: 'Certification Document' },
]

export function DocumentUploadStep({
  documents,
  requiredSupportingDocs,
  onChange,
}: DocumentUploadStepProps) {
  const [selectedCategory, setSelectedCategory] =
    useState<QuotationDocumentCategory>('Quotation PDF')
  const [previewDoc, setPreviewDoc] = useState<{
    name: string
    url: string
    type: string
  } | null>(null)

  const handleFilesAccepted = (files: File[]) => {
    const added: QuotationDocumentMetadata[] = files.map((file) => {
      const id = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      registerSessionDocumentFile(id, file)
      return {
        id,
        category: selectedCategory,
        fileName: file.name,
        fileSizeBytes: file.size,
        fileType: file.type || 'application/octet-stream',
        selectedInSessionOnly: true,
        statusLabel: 'Selected in Browser Session',
      }
    })
    onChange([...documents, ...added])
  }

  const handleRemove = (id: string) => {
    removeSessionDocumentFile(id)
    onChange(documents.filter((doc) => doc.id !== id))
  }

  const handlePreview = (id: string) => {
    const file = getSessionDocumentFile(id)
    if (!file) return
    const url = URL.createObjectURL(file)
    setPreviewDoc({ name: file.name, url, type: file.type })
  }

  const closePreview = () => {
    if (previewDoc) {
      URL.revokeObjectURL(previewDoc.url)
    }
    setPreviewDoc(null)
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Step 4: Supporting Documents
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Select your quotation PDF, business registration, product datasheets,
          warranty and certification files.
        </p>
      </div>

      {requiredSupportingDocs.length > 0 && (
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
          <p className="font-semibold text-[#0F172A]">
            Buyer Requested Supporting Documents:
          </p>
          <p className="mt-1 text-[#64748B]">
            {requiredSupportingDocs.join(' · ')}
          </p>
        </div>
      )}

      <div className="max-w-xs">
        <Select
          label="Document Category for Next Selection"
          options={DOC_CATEGORIES}
          value={selectedCategory}
          onChange={(e) =>
            setSelectedCategory(e.target.value as QuotationDocumentCategory)
          }
        />
      </div>

      <FileUpload
        items={documents.map((doc) => ({
          id: doc.id,
          category: doc.category,
          fileName: doc.fileName,
          fileSizeBytes: doc.fileSizeBytes,
          fileType: doc.fileType,
          statusLabel: doc.statusLabel,
          canPreviewInSession: Boolean(getSessionDocumentFile(doc.id)),
        }))}
        onFilesAccepted={handleFilesAccepted}
        onRemoveItem={handleRemove}
        onPreviewItem={handlePreview}
        helperText="Frontend-only selection: files stay in temporary browser memory for this session. Only non-sensitive file metadata is stored in the mock workflow; actual uploads and AI analysis arrive in Phase 6."
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-[#2563EB]">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Files are not uploaded to a remote server or saved into localStorage.
          Actual encrypted document storage and AI parsing will be connected in
          later phases.
        </span>
      </div>

      <Modal
        isOpen={Boolean(previewDoc)}
        onClose={closePreview}
        title={previewDoc?.name ?? 'Document Preview'}
        description="Temporary browser session preview"
        size="lg"
      >
        {previewDoc && previewDoc.type.startsWith('image/') ? (
          <img
            src={previewDoc.url}
            alt={previewDoc.name}
            className="max-h-[65vh] w-full rounded-lg object-contain"
          />
        ) : previewDoc && previewDoc.type === 'application/pdf' ? (
          <iframe
            title={previewDoc.name}
            src={previewDoc.url}
            className="h-[65vh] w-full rounded-lg border border-[#E2E8F0]"
          />
        ) : (
          <p className="text-sm text-[#64748B]">
            In-browser visual preview is available for PDF and image files. Word
            documents ({previewDoc?.name}) are tracked via metadata for this
            session.
          </p>
        )}
      </Modal>
    </div>
  )
}
