import {
  Ban,
  Copy,
  Edit3,
  Eye,
  Send,
  Trash2,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  getBuyerEditTenderRoute,
  getBuyerTenderDetailsRoute,
} from '../../../constants/routes'
import type { Tender } from '../../../types/tender'
import { Button } from '../../ui'

export interface TenderActionsProps {
  tender: Tender
  isBusy?: boolean
  compact?: boolean
  onPublishDraft: (tender: Tender) => void
  onDuplicate: (tender: Tender) => void
  onRequestDeleteDraft: (tender: Tender) => void
  onRequestCancelTender: (tender: Tender) => void
}

export function TenderActions({
  tender,
  isBusy = false,
  compact = false,
  onPublishDraft,
  onDuplicate,
  onRequestDeleteDraft,
  onRequestCancelTender,
}: TenderActionsProps) {
  const isDraft = tender.status === 'Draft'
  const canCancel = ['Open', 'Closed', 'Under Evaluation'].includes(
    tender.status,
  )

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Link to={getBuyerTenderDetailsRoute(tender.id)}>
        <Button
          variant="outline"
          size="sm"
          leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          {compact ? 'View' : 'View Details'}
        </Button>
      </Link>

      {isDraft ? (
        <>
          <Link to={getBuyerEditTenderRoute(tender.id)}>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Edit3 className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Edit Draft
            </Button>
          </Link>
          <Button
            variant="primary"
            size="sm"
            disabled={isBusy}
            onClick={() => onPublishDraft(tender)}
            leftIcon={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Publish
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={isBusy}
            onClick={() => onRequestDeleteDraft(tender)}
            className="text-red-600 hover:bg-red-50 hover:text-red-700"
            leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Delete
          </Button>
        </>
      ) : (
        <span
          title="Demo workflow rule: committed selection rules cannot be edited after publishing"
          className="inline-flex cursor-not-allowed items-center rounded-lg border border-dashed border-[#E2E8F0] px-2.5 py-1.5 text-[11px] font-medium text-[#64748B]"
        >
          Locked (Published)
        </span>
      )}

      <Button
        variant="ghost"
        size="sm"
        disabled={isBusy}
        onClick={() => onDuplicate(tender)}
        title="Duplicate as New Draft"
        leftIcon={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
      >
        Duplicate
      </Button>

      {canCancel && (
        <Button
          variant="ghost"
          size="sm"
          disabled={isBusy}
          onClick={() => onRequestCancelTender(tender)}
          className="text-red-600 hover:bg-red-50 hover:text-red-700"
          leftIcon={<Ban className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Cancel
        </Button>
      )}
    </div>
  )
}
