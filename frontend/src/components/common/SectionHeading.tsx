import { cn } from '../../utils/cn'
import { Badge } from '../ui'

export interface SectionHeadingProps {
  headingId?: string
  eyebrow?: string
  title: string
  description?: string
  align?: 'left' | 'center'
  theme?: 'light' | 'dark'
  className?: string
}

export function SectionHeading({
  headingId,
  eyebrow,
  title,
  description,
  align = 'center',
  theme = 'light',
  className,
}: SectionHeadingProps) {
  const isCentered = align === 'center'
  const isDark = theme === 'dark'

  return (
    <div
      className={cn(
        'flex flex-col gap-3',
        isCentered ? 'mx-auto max-w-2xl items-center text-center' : 'max-w-2xl items-start text-left',
        className,
      )}
    >
      {eyebrow && (
        <Badge
          variant={isDark ? 'darkSurface' : 'emerald'}
          size="md"
          dot
        >
          {eyebrow}
        </Badge>
      )}
      <h2
        id={headingId}
        className={cn(
          'text-3xl font-bold tracking-tight sm:text-4xl',
          isDark ? 'text-white' : 'text-[#0F172A]',
        )}
      >
        {title}
      </h2>
      {description && (
        <p
          className={cn(
            'text-base leading-relaxed sm:text-lg',
            isDark ? 'text-slate-300' : 'text-[#64748B]',
          )}
        >
          {description}
        </p>
      )}
    </div>
  )
}
