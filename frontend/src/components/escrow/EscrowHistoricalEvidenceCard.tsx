import { ExternalLink, History } from 'lucide-react'
import { HISTORICAL_PREPROD_EVIDENCE } from '../../utils/transactionFormatters'
import { Badge, Card, CardHeader, CardTitle } from '../ui'

export function EscrowHistoricalEvidenceCard() {
  return (
    <Card variant="default" padding="md" className="border-[#E2E8F0] bg-white">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#0F172A]" aria-hidden="true" />
            <CardHeader className="mb-0">
              <CardTitle>Historical Preprod Demonstration Evidence</CardTitle>
            </CardHeader>
          </div>
          <Badge variant="neutral" size="sm">
            Historical Reference Only (Not Current Tender Tx)
          </Badge>
        </div>

        <p className="text-xs leading-relaxed text-[#64748B]">
          Verified standalone Cardano Preprod testnet settlement proofs from
          prior demonstration runs. These historical records are for technical
          verification only and are not attached to any active tender or
          presented as newly executed transactions.
        </p>

        <div className="grid gap-3 md:grid-cols-2">
          {HISTORICAL_PREPROD_EVIDENCE.map((record) => (
            <div
              key={record.id}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#0F172A]">
                  {record.label}
                </span>
                <Badge variant="blue" size="sm">
                  {record.outcomeKind}
                </Badge>
              </div>
              <p className="mt-1 text-[11px] text-[#64748B]">
                {record.description}
              </p>
              <p className="mt-2 font-mono text-[11px] break-all text-[#0F172A]">
                {record.txHash}
              </p>
              <a
                href={record.explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
              >
                View on Preprod Cardanoscan
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}
