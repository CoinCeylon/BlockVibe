import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../utils/cn'

export type CardVariant = 'default' | 'elevated' | 'muted' | 'dark'
export type CardPadding = 'none' | 'sm' | 'md' | 'lg'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant
  padding?: CardPadding
  hoverable?: boolean
  children: ReactNode
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default: 'bg-white border border-[#E2E8F0] text-[#0F172A] shadow-xs',
  elevated: 'bg-white border border-[#E2E8F0] text-[#0F172A] shadow-md',
  muted: 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A]',
  dark: 'bg-[#0F172A] border border-slate-800 text-white shadow-lg',
}

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
}

export function Card({
  variant = 'default',
  padding = 'md',
  hoverable = false,
  className,
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        'rounded-2xl transition-all duration-200',
        VARIANT_CLASSES[variant],
        PADDING_CLASSES[padding],
        hoverable &&
          (variant === 'dark'
            ? 'hover:border-slate-700 hover:shadow-xl'
            : 'hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md'),
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export function CardHeader({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('mb-4 flex flex-col gap-1.5', className)} {...props}>
      {children}
    </div>
  )
}

export function CardTitle({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('text-lg font-semibold tracking-tight', className)}
      {...props}
    >
      {children}
    </h3>
  )
}

export function CardDescription({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn('text-sm leading-relaxed text-[#64748B]', className)}
      {...props}
    >
      {children}
    </p>
  )
}

export function CardContent({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn(className)} {...props}>
      {children}
    </div>
  )
}

export function CardFooter({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'mt-6 flex items-center justify-between border-t border-[#E2E8F0] pt-4',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
