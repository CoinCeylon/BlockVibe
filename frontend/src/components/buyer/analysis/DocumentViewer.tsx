import { FileText, Maximize2, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getSessionDocumentFile } from '../../../services/quotationService'
import type { DocumentAnalysisRecord } from '../../../types/analysis'
import type { QuotationRecord } from '../../../types/quotation'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Card, CardHeader, CardTitle, Modal } from '../../ui'

export interface DocumentViewerProps {
  analysis: DocumentAnalysisRecord
  quotation: QuotationRecord
}

function formatBytes(bytes?: number): string {
  if (!bytes) return 'Synthetic metadata'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function DocumentViewer({ analysis, quotation }: DocumentViewerProps) {
  const primaryDoc = quotation.documents[0]
  const localFile = primaryDoc ? getSessionDocumentFile(primaryDoc.id) : undefined

  const [zoomPercent, setZoomPercent] = useState(100)
  const [expandOpen, setExpandOpen] = useState(false)
  const [objectUrl, setObjectUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!localFile) return
    const url = URL.createObjectURL(localFile)
    const timer = window.setTimeout(() => setObjectUrl(url), 0)
    return () => {
      window.clearTimeout(timer)
      URL.revokeObjectURL(url)
    }
  }, [localFile])

  const renderDocumentBody = () => {
    if (localFile && objectUrl) {
      if (localFile.type === 'application/pdf') {
        return (
          <iframe
            title={localFile.name}
            src={objectUrl}
            style={{
              transform: `scale(${zoomPercent / 100})`,
              transformOrigin: 'top left',
            }}
            className="h-[460px] w-full rounded-xl border border-[#E2E8F0] bg-white"
          />
        )
      }
      if (localFile.type.startsWith('image/')) {
        return (
          <div className="overflow-auto rounded-xl border border-[#E2E8F0] bg-white p-3">
            <img
              src={objectUrl}
              alt={localFile.name}
              style={{ width: `${zoomPercent}%` }}
              className="mx-auto rounded-lg object-contain"
            />
          </div>
        )
      }
    }

    return (
      <div
        style={{ fontSize: `${Math.max(85, zoomPercent)}%` }}
        className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-inner"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
          <div>
            <p className="font-mono text-xs font-semibold text-[#059669]">
              SYNTHETIC QUOTATION DOCUMENT PREVIEW
            </p>
            <h3 className="mt-1 text-base font-bold text-[#0F172A]">
              {quotation.supplierInfo.organizationName}
            </h3>
            <p className="text-xs text-[#64748B]">
              Reg: {quotation.supplierInfo.registrationNumber} ·{' '}
              {quotation.supplierInfo.businessAddress}
            </p>
          </div>
          <Badge variant="amber" size="sm">
            No Local PDF Attached
          </Badge>
        </div>

        <div className="space-y-3 text-xs text-[#0F172A]">
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#F8FAFC] p-3">
            <div>
              <span className="text-[#64748B]">Quotation Ref:</span>{' '}
              <strong className="font-mono">
                {quotation.quotationReference}
              </strong>
            </div>
            <div>
              <span className="text-[#64748B]">Tender Ref:</span>{' '}
              <strong className="font-mono">{quotation.tenderReference}</strong>
            </div>
            <div>
              <span className="text-[#64748B]">Delivery Lead Time:</span>{' '}
              <strong>{quotation.deliveryTerms.deliveryDays} days</strong>
            </div>
            <div>
              <span className="text-[#64748B]">Warranty:</span>{' '}
              <strong>{quotation.deliveryTerms.warrantyDetails}</strong>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[11px] text-[#64748B] uppercase">
                <tr>
                  <th className="px-3 py-2">Offered Product</th>
                  <th className="px-3 py-2">Qty</th>
                  <th className="px-3 py-2">Unit Price</th>
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {quotation.items.map((item) => (
                  <tr key={item.tenderItemId}>
                    <td className="px-3 py-2">
                      <p className="font-semibold">
                        {item.offeredProduct} ({item.brand} {item.model})
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {item.technicalSpecifications}
                      </p>
                    </td>
                    <td className="px-3 py-2">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="px-3 py-2">{formatLkr(item.unitPrice)}</td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatLkr(quotation.pricing.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-[11px] text-[#2563EB]">
            Preview Note: Original supplier PDF bytes are not stored in demo
            localStorage. This clearly labelled synthetic quotation summary
            represents the structured record until a real document store is
            connected.
          </p>
        </div>
      </div>
    )
  }

  return (
    <>
      <Card variant="default" padding="md" className="flex flex-col">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <CardHeader className="mb-0">
            <div className="flex items-center gap-2">
              <FileText
                className="h-4.5 w-4.5 text-[#10B981]"
                aria-hidden="true"
              />
              <CardTitle>Document Viewer</CardTitle>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              {analysis.documentName} · {analysis.documentType} ·{' '}
              {formatBytes(analysis.fileSizeBytes)} ·{' '}
              {analysis.pageCount ?? 1} page(s)
            </p>
          </CardHeader>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              aria-label="Zoom out document"
              onClick={() => setZoomPercent((z) => Math.max(75, z - 10))}
              leftIcon={<ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {zoomPercent}%
            </Button>
            <Button
              variant="outline"
              size="sm"
              aria-label="Zoom in document"
              onClick={() => setZoomPercent((z) => Math.min(130, z + 10))}
              leftIcon={<ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />}
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setExpandOpen(true)}
              leftIcon={
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              }
            >
              Expand
            </Button>
          </div>
        </div>

        <div className="overflow-auto rounded-xl bg-[#F8FAFC] p-2">
          {renderDocumentBody()}
        </div>
      </Card>

      <Modal
        isOpen={expandOpen}
        onClose={() => setExpandOpen(false)}
        title={analysis.documentName}
        description={`${analysis.documentType} · ${formatBytes(analysis.fileSizeBytes)}`}
        size="xl"
      >
        <div className="max-h-[70vh] overflow-auto">{renderDocumentBody()}</div>
      </Modal>
    </>
  )
}
