import { FilePlus2, FileText, Trash2, UploadCloud } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import type {
  DeliveryEvidenceCategory,
  DeliveryEvidenceMetadata,
} from '../../../types/delivery'
import { validateEvidenceFile } from '../../../utils/deliveryValidation'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Select } from '../../ui/Select'

interface DeliveryEvidenceStepProps {
  evidence: DeliveryEvidenceMetadata[]
  onChange: (next: DeliveryEvidenceMetadata[]) => void
}

const CATEGORIES: DeliveryEvidenceCategory[] = [
  'Delivery Note',
  'Product Photographs',
  'Warranty Certificate',
  'Packing List',
  'Other Supporting Document',
]

export function DeliveryEvidenceStep({
  evidence,
  onChange,
}: DeliveryEvidenceStepProps) {
  const [selectedCategory, setSelectedCategory] =
    useState<DeliveryEvidenceCategory>('Delivery Note')
  const [uploadError, setUploadError] = useState<string | null>(null)

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null)
    const files = e.target.files
    if (!files || files.length === 0) return

    const additions: DeliveryEvidenceMetadata[] = []
    for (const file of Array.from(files)) {
      const validationErr = validateEvidenceFile(file)
      if (validationErr) {
        setUploadError(validationErr)
        e.target.value = ''
        return
      }
      additions.push({
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        category: selectedCategory,
        fileName: file.name,
        fileSizeBytes: file.size,
        fileType: file.type || 'application/octet-stream',
        selectedInSessionOnly: true,
        addedAt: new Date().toISOString(),
        note: 'Temporary browser selection metadata (not uploaded to server).',
      })
    }

    onChange([...evidence, ...additions])
    e.target.value = ''
  }

  const handleAddSyntheticPackage = () => {
    setUploadError(null)
    const now = new Date().toISOString()
    onChange([
      ...evidence,
      {
        id: `ev-demo-${Date.now()}-1`,
        category: 'Delivery Note',
        fileName: 'Signed_Delivery_Handover_Note_Demo.pdf',
        fileSizeBytes: 214000,
        fileType: 'application/pdf',
        selectedInSessionOnly: false,
        addedAt: now,
        note: 'Synthetic demo document metadata for hackathon presentation.',
      },
      {
        id: `ev-demo-${Date.now()}-2`,
        category: 'Warranty Certificate',
        fileName: 'Manufacturer_Warranty_Certificate_Demo.pdf',
        fileSizeBytes: 158000,
        fileType: 'application/pdf',
        selectedInSessionOnly: false,
        addedAt: now,
        note: 'Synthetic demo document metadata for hackathon presentation.',
      },
    ])
  }

  const handleRemove = (id: string) => {
    onChange(evidence.filter((ev) => ev.id !== id))
  }

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
        <div>
          <h3 className="text-base font-semibold text-[#0F172A]">
            Supporting Handover Evidence
          </h3>
          <p className="text-xs text-[#64748B]">
            Select delivery notes, product photos, warranty certificates, or
            packing lists. Frontend Demo Mode stores file metadata only and does
            not upload confidential binaries to a server.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={handleAddSyntheticPackage}
        >
          Add Demo Evidence Metadata
        </Button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Select
          label="Document Category"
          value={selectedCategory}
          onChange={(e) =>
            setSelectedCategory(e.target.value as DeliveryEvidenceCategory)
          }
          options={CATEGORIES.map((cat) => ({ label: cat, value: cat }))}
        />

        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
            Select Files (PDF, PNG, JPG, WEBP up to 10 MB)
          </label>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-3 text-xs font-medium text-[#0F172A] hover:border-[#10B981]">
            <UploadCloud className="h-4 w-4 text-[#059669]" aria-hidden="true" />
            <span>Choose files from device (session metadata only)</span>
            <input
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {uploadError ? (
        <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {uploadError}
        </p>
      ) : null}

      <div className="mt-4 space-y-2">
        {evidence.map((item) => (
          <div
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs"
          >
            <div className="flex items-center gap-2.5">
              <FileText className="h-4 w-4 text-[#0F172A]" aria-hidden="true" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#0F172A]">
                    {item.fileName}
                  </span>
                  <Badge variant="blue">{item.category}</Badge>
                </div>
                <p className="text-[11px] text-[#64748B]">
                  {(item.fileSizeBytes / 1024).toFixed(1)} KB •{' '}
                  {item.note || 'Session metadata'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleRemove(item.id)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-red-600 hover:bg-red-50"
              aria-label={`Remove ${item.fileName}`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Remove
            </button>
          </div>
        ))}
      </div>
    </Card>
  )
}
