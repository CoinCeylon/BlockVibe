import { cn } from '../../utils/cn'

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg'
export type AvatarStatus = 'online' | 'verified' | 'offline'

export interface AvatarProps {
  name: string
  src?: string
  alt?: string
  size?: AvatarSize
  status?: AvatarStatus
  className?: string
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'h-7 w-7 text-xs',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
}

const STATUS_CLASSES: Record<AvatarStatus, string> = {
  online: 'bg-[#10B981]',
  verified: 'bg-[#2563EB]',
  offline: 'bg-slate-400',
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'FT'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function Avatar({
  name,
  src,
  alt,
  size = 'md',
  status,
  className,
}: AvatarProps) {
  return (
    <div className={cn('relative inline-flex shrink-0', className)}>
      {src ? (
        <img
          src={src}
          alt={alt ?? name}
          className={cn(
            'rounded-full border border-[#E2E8F0] object-cover',
            SIZE_CLASSES[size],
          )}
        />
      ) : (
        <span
          aria-label={alt ?? name}
          className={cn(
            'inline-flex items-center justify-center rounded-full bg-[#0F172A] font-semibold text-white',
            SIZE_CLASSES[size],
          )}
        >
          {getInitials(name)}
        </span>
      )}
      {status && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full ring-2 ring-white',
            STATUS_CLASSES[status],
          )}
        />
      )}
    </div>
  )
}
