export const MAX_QUOTATION_PDF_BYTES = 20 * 1024 * 1024
export const MAX_QUOTATION_DOCUMENTS = 5

export function formatDocumentByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`
}

export function validateQuotationPdfFilename(filename: string): string | null {
  if (typeof filename !== 'string' || !filename.trim()) {
    return 'A valid PDF filename is required.'
  }
  if (filename !== filename.trim()) {
    return 'Filename must not start or end with whitespace.'
  }
  if (filename.length > 255) {
    return 'Filename must be at most 255 characters.'
  }
  if (
    filename.includes('/') ||
    filename.includes('\\') ||
    filename.includes(':') ||
    filename === '.' ||
    filename === '..'
  ) {
    return 'Filename contains unsupported path characters.'
  }
  // Check C0/C1 control characters safely without literal control escapes
  for (let i = 0; i < filename.length; i += 1) {
    const code = filename.charCodeAt(i)
    if ((code >= 0 && code <= 31) || (code >= 127 && code <= 159)) {
      return 'Filename contains invalid control characters.'
    }
  }
  if (!filename.toLowerCase().endsWith('.pdf')) {
    return 'Only files with a .pdf extension are allowed.'
  }
  return null
}

export interface SelectablePdfFileLike {
  name: string
  type?: string
  size: number
}

export function validateQuotationPdfSelection(
  file: SelectablePdfFileLike,
  existingDocumentCount: number,
  expectedUpdatedAt?: string | null,
): string | null {
  if (!expectedUpdatedAt || !expectedUpdatedAt.trim()) {
    return 'Latest quotation revision timestamp (updated_at) is required. Reload before uploading.'
  }

  if (existingDocumentCount >= MAX_QUOTATION_DOCUMENTS) {
    return `Maximum ${MAX_QUOTATION_DOCUMENTS} PDF documents per quotation reached.`
  }

  const filenameError = validateQuotationPdfFilename(file.name)
  if (filenameError) {
    return filenameError
  }

  if (file.type !== 'application/pdf') {
    return 'Only application/pdf files are supported for quotation document upload.'
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return 'The selected PDF file is empty.'
  }

  if (file.size > MAX_QUOTATION_PDF_BYTES) {
    return 'PDF exceeds the 20 MiB maximum file size limit.'
  }

  return null
}

const PDF_MAGIC_PREFIX = [0x25, 0x50, 0x44, 0x46, 0x2d] // %PDF-

export function hasValidPdfSignatureBytes(bytes: Uint8Array): boolean {
  if (bytes.length < PDF_MAGIC_PREFIX.length) {
    return false
  }
  for (let i = 0; i < PDF_MAGIC_PREFIX.length; i += 1) {
    if (bytes[i] !== PDF_MAGIC_PREFIX[i]) {
      return false
    }
  }
  return true
}

export async function validateQuotationPdfSignature(
  file: Blob,
): Promise<string | null> {
  if (typeof file.slice !== 'function') {
    return null
  }
  const head = file.slice(0, 5)
  if (typeof head.arrayBuffer !== 'function') {
    return null
  }
  const buffer = await head.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  if (!hasValidPdfSignatureBytes(bytes)) {
    return 'Invalid PDF file signature: file must begin with %PDF-.'
  }
  return null
}

/**
 * Builds the multipart FormData payload required by
 * POST /api/v1/quotations/{quotation_id}/documents.
 * Preserves the exact expected_updated_at string verbatim.
 */
export function buildQuotationDocumentUploadFormData(
  file: File | Blob,
  expectedUpdatedAt: string,
  filename?: string,
): FormData {
  if (!expectedUpdatedAt || !expectedUpdatedAt.trim()) {
    throw new Error('Exact server updated_at revision token is required.')
  }

  const formData = new FormData()
  if (filename) {
    formData.append('file', file, filename)
  } else {
    formData.append('file', file)
  }
  formData.append('expected_updated_at', expectedUpdatedAt)
  return formData
}
