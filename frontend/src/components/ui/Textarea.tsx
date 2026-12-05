import { useId } from 'react'
import type { TextareaHTMLAttributes } from 'react'
import { cn } from '../../utils/cn'

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  helperText?: string
  error?: string
}

export function Textarea({
  label,
  helperText,
  error,
  id,
  rows = 4,
  className,
  required,
  ...props
}: TextareaProps) {
  const generatedId = useId()
  const textareaId = id ?? generatedId
  const messageId = `${textareaId}-message`

  return (
    <div className="flex w-full flex-col gap-1.5">
      {label && (
        <label
          htmlFor={textareaId}
          className="text-sm font-medium text-[#0F172A]"
        >
          {label}
          {required && <span className="ml-1 text-red-500">*</span>}
        </label>
      )}
      <textarea
        id={textareaId}
        rows={rows}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error || helperText ? messageId : undefined}
        className={cn(
          'w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B]/70',
          'transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-1',
          error
            ? 'border-red-500 focus:border-red-500 focus:ring-red-200'
            : 'border-[#E2E8F0] focus:border-[#10B981] focus:ring-[#10B981]/20',
          'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400',
          className,
        )}
        {...props}
      />
      {(error || helperText) && (
        <p
          id={messageId}
          className={cn(
            'text-xs',
            error ? 'font-medium text-red-600' : 'text-[#64748B]',
          )}
        >
          {error ?? helperText}
        </p>
      )}
    </div>
  )
}
