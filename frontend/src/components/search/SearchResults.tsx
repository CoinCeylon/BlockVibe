import { Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { WorkspaceSearchResult } from '../../types/search'
import { Badge } from '../ui/Badge'

interface SearchResultsProps {
  query: string
  results: WorkspaceSearchResult[]
  isIntegrationMode: boolean
  onSelect: () => void
}

export function SearchResults({
  query,
  results,
  isIntegrationMode,
  onSelect,
}: SearchResultsProps) {
  if (isIntegrationMode) {
    return (
      <div className="p-4 text-xs text-[#64748B]">
        Global workspace search requires confirmed backend indexing endpoints in
        Integration Mode.
      </div>
    )
  }

  if (query.trim().length < 2) {
    return (
      <div className="p-4 text-xs text-[#64748B]">
        Type at least 2 characters to search tenders, deliveries, escrows, and
        contracts.
      </div>
    )
  }

  if (results.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1.5 p-5 text-center text-xs text-[#64748B]">
        <Search className="h-4 w-4 text-slate-400" aria-hidden="true" />
        <p className="font-medium text-[#0F172A]">
          No matching records for &ldquo;{query.trim()}&rdquo;
        </p>
      </div>
    )
  }

  return (
    <ul className="max-h-80 divide-y divide-[#E2E8F0] overflow-y-auto">
      {results.map((item) => (
        <li key={`${item.category}-${item.id}`}>
          <Link
            to={item.href}
            onClick={onSelect}
            className="flex items-start justify-between gap-2 px-3.5 py-2.5 text-xs transition hover:bg-[#F8FAFC]"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold text-[#0F172A]">
                {item.title}
              </p>
              <p className="truncate text-[11px] text-[#64748B]">
                {item.subtitle}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {item.badgeText ? (
                <Badge variant="neutral" size="sm">
                  {item.badgeText}
                </Badge>
              ) : null}
              <Badge variant="blue" size="sm">
                {item.category}
              </Badge>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  )
}
