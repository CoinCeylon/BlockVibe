import { AlertCircle, Eye, FileText, Trash2, UploadCloud } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { cn } from '../../utils/cn'
import { Badge } from './Badge'
import { Button } from './Button'

export interface UploadedFilePreviewItem {
  id: string
  category: string
  fileName: string
  fileSizeBytes: number
  fileType: string
  statusLabel: string
  canPreviewInSession: boolean
}

export interface FileUploadProps {
  items: UploadedFilePreviewItem[]
  acceptedTypes?: string[]
  allowedExtensions?: string[]
  acceptAttribute?: string
  maxSizeBytes?: number
  multiple?: boolean
  disabled?: boolean
  dropzoneTitle?: string
  dropzoneSubtitle?: string
  browseLabel?: string
  hideRemoveAction?: boolean
  onFilesAccepted: (files: File[]) => void
  onRemoveItem: (id: string) => void
  onPreviewItem?: (id: string) => void
  helperText?: string
}

const DEFAULT_ACCEPTED_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]

const DEFAULT_ALLOWED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.doc', '.docx']

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function FileUpload({
  items,
  acceptedTypes = DEFAULT_ACCEPTED_TYPES,
  allowedExtensions = DEFAULT_ALLOWED_EXTENSIONS,
  acceptAttribute = '.pdf,.png,.jpg,.jpeg,.doc,.docx',
  maxSizeBytes = 10 * 1024 * 1024,
  multiple = true,
  disabled = false,
  dropzoneTitle = 'Drag and drop supporting files here',
  dropzoneSubtitle,
  browseLabel = 'Browse Files',
  hideRemoveAction = false,
  onFilesAccepted,
  onRemoveItem,
  onPreviewItem,
  helperText,
}: FileUploadProps) {
  const inputId = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)

  const processFiles = (fileList: FileList | null) => {
    if (disabled || !fileList || fileList.length === 0) return
    setValidationError(null)

    const accepted: File[] = []
    const rejectedMessages: string[] = []

    const candidates = multiple ? Array.from(fileList) : [fileList[0]]

    candidates.forEach((file) => {
      const lowerName = file.name.toLowerCase()
      const extensionAllowed = allowedExtensions.some((ext) =>
        lowerName.endsWith(ext.toLowerCase()),
      )
      const mimeMatches = acceptedTypes.includes(file.type)
      const typeAllowed =
        allowedExtensions.length === 1 && allowedExtensions[0] === '.pdf'
          ? mimeMatches && extensionAllowed
          : mimeMatches || extensionAllowed

      if (!typeAllowed) {
        rejectedMessages.push(
          `${file.name}: unsupported file type.`,
        )
        return
      }
      if (file.size <= 0) {
        rejectedMessages.push(`${file.name}: empty file cannot be uploaded.`)
        return
      }
      if (file.size > maxSizeBytes) {
        rejectedMessages.push(
          `${file.name}: exceeds ${formatFileSize(maxSizeBytes)} limit.`,
        )
        return
      }
      accepted.push(file)
    })

    if (rejectedMessages.length > 0) {
      setValidationError(rejectedMessages.join(' '))
    }

    if (accepted.length > 0) {
      onFilesAccepted(accepted)
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    processFiles(event.dataTransfer.files)
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors',
          isDragging
            ? 'border-[#10B981] bg-emerald-50/50'
            : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-slate-300',
        )}
      >
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#10B981] shadow-2xs">
          <UploadCloud className="h-6 w-6" aria-hidden="true" />
        </div>

        <p className="text-sm font-semibold text-[#0F172A]">
          {dropzoneTitle}
        </p>
        <p className="mt-1 text-xs text-[#64748B]">
          {dropzoneSubtitle ??
            `PDF, PNG, JPG, DOC or DOCX up to ${formatFileSize(maxSizeBytes)} per file`}
        </p>

        <input
          ref={fileInputRef}
          id={inputId}
          type="file"
          multiple={multiple}
          disabled={disabled}
          accept={acceptAttribute}
          onChange={(e) => processFiles(e.target.files)}
          className="sr-only"
        />

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-4"
          disabled={disabled}
          onClick={() => fileInputRef.current?.click()}
        >
          {browseLabel}
        </Button>

        {helperText && (
          <p className="mt-3 max-w-md text-[11px] leading-relaxed text-[#64748B]">
            {helperText}
          </p>
        )}
      </div>

      {validationError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      )}

      {items.length > 0 && (
        <ul className="space-y-2.5">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-xs"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-[#10B981]">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#0F172A]">
                    {item.fileName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">
                    {item.category} · {formatFileSize(item.fileSizeBytes)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Badge variant="amber" size="sm">
                  {item.statusLabel}
                </Badge>

                {item.canPreviewInSession && onPreviewItem && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onPreviewItem(item.id)}
                    leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Preview
                  </Button>
                )}

                {!hideRemoveAction && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onRemoveItem(item.id)}
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                    aria-label={`Remove ${item.fileName}`}
                    leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
