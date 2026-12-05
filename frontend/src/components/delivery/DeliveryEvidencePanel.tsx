import { FileText, ShieldCheck } from 'lucide-react'
import type { DeliveryEvidenceMetadata } from '../../types/delivery'
import { formatDateTime } from '../../utils/tenderFormatters'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'

interface DeliveryEvidencePanelProps {
  evidence: DeliveryEvidenceMetadata[]
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function DeliveryEvidencePanel({
  evidence,
}: DeliveryEvidencePanelProps) {
  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
        <div>
          <h3 className="text-base font-semibold text-[#0F172A]">
            Supporting Delivery Evidence
          </h3>
          <p className="text-xs text-[#64748B]">
            Handover document metadata recorded in demo session (files are not
            uploaded to an external storage server).
          </p>
        </div>
        <Badge variant="neutral">{evidence.length} item(s)</Badge>
      </div>

      {evidence.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={FileText}
            title="No delivery evidence submitted yet"
            description="Delivery notes, photographs, packing lists, and warranty certificates will appear here once submitted."
          />
        </div>
      ) : (
        <div className="mt-4 divide-y divide-[#E2E8F0]">
          {evidence.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F8FAFC] text-[#0F172A]">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-[#0F172A]">
                      {item.fileName}
                    </p>
                    <Badge variant="blue">{item.category}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {formatFileSize(item.fileSizeBytes)} • {item.fileType || 'Document'} •{' '}
                    {formatDateTime(item.addedAt)}
                  </p>
                  {item.note ? (
                    <p className="mt-0.5 text-[11px] text-[#0F172A]">
                      {item.note}
                    </p>
                  ) : null}
                </div>
              </div>
              <Badge
                variant="neutral"
                icon={<ShieldCheck className="h-3 w-3" aria-hidden="true" />}
              >
                {item.selectedInSessionOnly
                  ? 'Session Metadata Only'
                  : 'Demo Record Metadata'}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
