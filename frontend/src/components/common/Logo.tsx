import { ShieldCheck } from 'lucide-react'
import { cn } from '../../utils/cn'

export type LogoTheme = 'light' | 'dark'
export type LogoSize = 'sm' | 'md' | 'lg'

export interface LogoProps {
  theme?: LogoTheme
  size?: LogoSize
  showSubtitle?: boolean
  className?: string
}

const ICON_CONTAINER_CLASSES: Record<LogoSize, string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-9 w-9 rounded-xl',
  lg: 'h-11 w-11 rounded-xl',
}

const ICON_CLASSES: Record<LogoSize, string> = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-6 w-6',
}

const TEXT_CLASSES: Record<LogoSize, string> = {
  sm: 'text-lg',
  md: 'text-xl',
  lg: 'text-2xl',
}

export function Logo({
  theme = 'light',
  size = 'md',
  showSubtitle = false,
  className,
}: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center border',
          theme === 'dark'
            ? 'border-emerald-500/30 bg-[#0F172A] text-[#10B981]'
            : 'border-[#0F172A]/10 bg-[#0F172A] text-[#10B981]',
          ICON_CONTAINER_CLASSES[size],
        )}
      >
        <ShieldCheck className={ICON_CLASSES[size]} aria-hidden="true" />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            'font-bold tracking-tight',
            TEXT_CLASSES[size],
          )}
        >
          <span className={theme === 'dark' ? 'text-white' : 'text-[#0F172A]'}>
            Fair
          </span>
          <span className="text-[#10B981]">Tender</span>
        </span>
        {showSubtitle && (
          <span
            className={cn(
              'mt-0.5 text-[11px] font-medium tracking-wide',
              theme === 'dark' ? 'text-slate-400' : 'text-[#64748B]',
            )}
          >
            Procurement &amp; Escrow
          </span>
        )}
      </span>
    </span>
  )
}
