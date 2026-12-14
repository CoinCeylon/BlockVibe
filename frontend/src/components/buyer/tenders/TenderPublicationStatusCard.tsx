import {
  AlertCircle,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import type { TenderPublicationStatus } from '../../../types/tender'
import type { BackendPublicationState } from '../../../types/tenderApi'
import {
  isSafeHttpUrl,
  isValidCardanoTxHash,
} from '../../../utils/tenderMappers'
import { formatDateTime } from '../../../utils/tenderFormatters'
import { Badge, Button, Card, CardHeader, CardTitle, Spinner } from '../../ui'

export interface TenderPublicationStatusCardProps {
  status: TenderPublicationStatus | null
  isLoading: boolean
  error: string | null
  onRefresh: () => void
}

const PUBLICATION_STATE_META: Record<
  BackendPublicationState,
  {
    label: string
    variant: 'neutral' | 'amber' | 'red' | 'emerald' | 'blue'
    description: string
  }
> = {
  NOT_STARTED: {
    label: 'Not Started (Confirmed Unpublished Draft)',
    variant: 'neutral',
    description:
      'Confirmed unpublished draft: no publication operation or blockchain commitment has started yet.',
  },
  PENDING: {
    label: 'Pending',
    variant: 'amber',
    description:
      'A publication operation has been initiated and is awaiting blockchain anchor confirmation.',
  },
  RECONCILIATION_REQUIRED: {
    label: 'Reconciliation Required',
    variant: 'red',
    description:
      'Blockchain transaction outcome requires backend reconciliation before publication can finalize.',
  },
  FAILED: {
    label: 'Failed',
    variant: 'red',
    description: 'The last recorded publication attempt failed.',
  },
  CONFIRMED_AWAITING_PUBLICATION: {
    label: 'Confirmed Anchor Awaiting Publication',
    variant: 'blue',
    description:
      'Cardano anchor confirmation was recorded, but tender publication has not finalized yet.',
  },
  PUBLISHED: {
    label: 'Published',
    variant: 'emerald',
    description:
      'Tender publication and blockchain anchor verification completed.',
  },
  CANCELLED: {
    label: 'Cancelled',
    variant: 'neutral',
    description: 'Tender was cancelled before rule commitment or publication.',
  },
  EXPIRED: {
    label: 'Expired',
    variant: 'red',
    description:
      'Uncommitted draft tender passed its submission deadline before publication.',
  },
  INCONSISTENT: {
    label: 'Inconsistent State',
    variant: 'red',
    description:
      'Publication records require backend inspection before proceeding.',
  },
}

export function TenderPublicationStatusCard({
  status,
  isLoading,
  error,
  onRefresh,
}: TenderPublicationStatusCardProps) {
  const meta = status ? PUBLICATION_STATE_META[status.publicationState] : null
  const hasValidTx = status ? isValidCardanoTxHash(status.cardanoTxId) : false
  const hasSafeExplorer = status ? isSafeHttpUrl(status.explorerUrl) : false

  return (
    <Card variant="default" padding="md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck
            className="h-4 w-4 text-[#059669]"
            aria-hidden="true"
          />
          <CardHeader className="mb-0">
            <CardTitle>Tender Publication &amp; Anchor Status (Read-Only)</CardTitle>
          </CardHeader>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isLoading}
          onClick={onRefresh}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Refresh Status
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2.5 py-4 text-xs text-[#64748B]">
          <Spinner size="sm" label="Loading publication status" />
          <span>
            Retrieving publication progress from{' '}
            <span className="font-mono">GET /tenders/{'{tender_id}'}/publication</span>...
          </span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Publication status unavailable: {error}
            </span>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onRefresh}>
            Retry
          </Button>
        </div>
      ) : !status || !meta ? (
        <p className="text-xs text-[#64748B]">
          Publication status has not been loaded for this tender.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={meta.variant} size="md">
              {meta.label}
            </Badge>
            <Badge variant="neutral" size="sm">
              State: {status.publicationState}
            </Badge>
            <Badge variant="neutral" size="sm">
              Tender Status: {status.tenderStatus}
            </Badge>
            <Badge variant="blue" size="sm">
              Rule Version: v{status.ruleVersion}
            </Badge>
          </div>

          <p className="text-xs text-[#64748B]">{meta.description}</p>

          <dl className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-[#64748B]">Published Timestamp</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {status.publishedAt
                  ? formatDateTime(status.publishedAt)
                  : 'Not published'}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Submission Deadline</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {formatDateTime(status.submissionDeadline)}{' '}
                {status.deadlinePassed ? '(Passed)' : '(Open Window)'}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Anchor Status / Operation</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {status.anchorStatus ?? 'Not recorded'}
                {status.operationState ? ` · ${status.operationState}` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Cardano Confirmations</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {status.anchorStatus || status.cardanoTxId || status.confirmations > 0
                  ? `${status.confirmations}${status.network ? ` (${status.network})` : ''}`
                  : 'Not anchored'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[#64748B]">Rule Commitment</dt>
              <dd className="mt-0.5 font-mono text-[11px] font-semibold text-[#0F172A] break-all">
                {status.ruleCommitment ?? 'Not generated (Null)'}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-[#64748B]">Cardano Anchor Transaction ID</dt>
              <dd className="mt-0.5 font-mono text-[11px] font-semibold text-[#0F172A] break-all">
                {status.cardanoTxId
                  ? hasValidTx
                    ? status.cardanoTxId
                    : 'Withheld (unrecognized tx hash format)'
                  : 'Not recorded'}
              </dd>
            </div>
            {status.operationId && (
              <div className="sm:col-span-2">
                <dt className="text-[#64748B]">Publication Operation ID</dt>
                <dd className="mt-0.5 font-mono text-[11px] text-[#0F172A] break-all">
                  {status.operationId}
                </dd>
              </div>
            )}
            {hasSafeExplorer && status.explorerUrl && (
              <div className="sm:col-span-2 flex items-end">
                <a
                  href={status.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#059669] hover:underline"
                >
                  Open Blockchain Explorer
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            )}
          </dl>

          <p className="text-[11px] text-[#64748B]">
            Read-only status from{' '}
            <span className="font-mono">
              GET /api/v1/tenders/{status.tenderId}/publication
            </span>
            . Buyer-facing publication execution remains disabled until the live publication mutation endpoint is implemented.
          </p>
        </div>
      )}
    </Card>
  )
}
