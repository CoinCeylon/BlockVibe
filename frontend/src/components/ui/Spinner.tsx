import { cn } from '../../utils/cn'

export type SpinnerSize = 'sm' | 'md' | 'lg'
export type SpinnerTone = 'emerald' | 'navy' | 'white'

export interface SpinnerProps {
  size?: SpinnerSize
  tone?: SpinnerTone
  label?: string
  className?: string
}

const SIZE_CLASSES: Record<SpinnerSize, string> = {
  sm: 'h-4 w-4 border-2',
  md: 'h-6 w-6 border-2',
  lg: 'h-9 w-9 border-[3px]',
}

const TONE_CLASSES: Record<SpinnerTone, string> = {
  emerald: 'border-[#10B981]/25 border-t-[#10B981]',
  navy: 'border-[#0F172A]/20 border-t-[#0F172A]',
  white: 'border-white/30 border-t-white',
}

export function Spinner({
  size = 'md',
  tone = 'emerald',
  label = 'Loading',
  className,
}: SpinnerProps) {
  return (
    <span role="status" className={cn('inline-flex items-center', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'animate-spin rounded-full',
          SIZE_CLASSES[size],
          TONE_CLASSES[tone],
        )}
      />
      <span className="sr-only">{label}</span>
    </span>
  )
}
