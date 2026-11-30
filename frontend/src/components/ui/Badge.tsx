import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../utils/cn'

export type BadgeVariant =
  | 'neutral'
  | 'emerald'
  | 'blue'
  | 'navy'
  | 'amber'
  | 'red'
  | 'darkSurface'

export type BadgeSize = 'sm' | 'md'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
  size?: BadgeSize
  dot?: boolean
  icon?: ReactNode
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-100 text-[#0F172A] border-slate-200',
  emerald: 'bg-emerald-50 text-[#059669] border-emerald-200',
  blue: 'bg-blue-50 text-[#2563EB] border-blue-200',
  navy: 'bg-[#0F172A] text-white border-[#0F172A]',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  darkSurface: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
}

const DOT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-slate-500',
  emerald: 'bg-[#10B981]',
  blue: 'bg-[#2563EB]',
  navy: 'bg-emerald-400',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
  darkSurface: 'bg-[#10B981]',
}

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'px-2.5 py-0.5 text-xs gap-1.5',
  md: 'px-3 py-1 text-xs font-semibold gap-1.5',
}

export function Badge({
  variant = 'neutral',
  size = 'sm',
  dot = false,
  icon,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border font-medium whitespace-nowrap',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cn('h-1.5 w-1.5 rounded-full', DOT_CLASSES[variant])}
        />
      )}
      {icon}
      <span>{children}</span>
    </span>
  )
}
