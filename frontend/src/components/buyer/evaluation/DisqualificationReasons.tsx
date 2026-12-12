export interface DisqualificationReasonsProps {
  reasons: string[]
  isDisqualified?: boolean
}

export function DisqualificationReasons({
  reasons,
  isDisqualified = false,
}: DisqualificationReasonsProps) {
  if (reasons.length === 0) {
    if (isDisqualified) {
      return (
        <span className="text-[11px] font-medium text-red-600">
          Disqualified by evaluation policy
        </span>
      )
    }
    return (
      <span className="text-[11px] font-medium text-[#059669]">
        All checked criteria satisfied
      </span>
    )
  }

  return (
    <ul className="space-y-1 text-[11px] text-[#64748B]">
      {reasons.map((reason) => (
        <li key={reason} className="leading-snug">
          • {reason}
        </li>
      ))}
    </ul>
  )
}
