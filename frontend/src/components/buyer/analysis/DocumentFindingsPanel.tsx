import { AlertTriangle } from 'lucide-react'
import type {
  DocumentFinding,
  FindingResolutionStatus,
} from '../../../types/analysis'
import { Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'
import { FindingCard } from './FindingCard'

export interface DocumentFindingsPanelProps {
  findings: DocumentFinding[]
  isBusy: boolean
  onUpdateFindingStatus: (
    findingId: string,
    status: FindingResolutionStatus,
  ) => Promise<void>
}

export function DocumentFindingsPanel({
  findings,
  isBusy,
  onUpdateFindingStatus,
}: DocumentFindingsPanelProps) {
  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Document Findings &amp; Inconsistency Checks</CardTitle>
        <CardDescription>
          Flags indicate extraction gaps or rule mismatches requiring human
          verification—not fraud or confirmed manipulation
        </CardDescription>
      </CardHeader>

      {findings.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="No findings generated yet"
          description="Run simulated analysis to inspect inconsistencies and missing information."
        />
      ) : (
        <div className="space-y-3">
          {findings.map((finding) => (
            <FindingCard
              key={finding.id}
              finding={finding}
              isBusy={isBusy}
              onUpdateStatus={onUpdateFindingStatus}
            />
          ))}
        </div>
      )}
    </Card>
  )
}
