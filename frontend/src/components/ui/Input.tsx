import { useId } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'
import { cn } from '../../utils/cn'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  helperText?: string
  error?: string
  leftIcon?: ReactNode
  rightIcon?: ReactNode
}

export function Input({
  label,
  helperText,
  error,
  leftIcon,
  rightIcon,
  id,
  className,
  required,
  ...props
}: InputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const messageId = `${inputId}-message`

  return (
    <div className="flex w-full flex-col gap-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="text-sm font-medium text-[#0F172A]"
        >
          {label}
          {required && <span className="ml-1 text-red-500">*</span>}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3 text-[#64748B]">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error || helperText ? messageId : undefined}
          className={cn(
            'h-10 w-full rounded-lg border bg-white px-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B]/70',
            'transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-1',
            error
              ? 'border-red-500 focus:border-red-500 focus:ring-red-200'
              : 'border-[#E2E8F0] focus:border-[#10B981] focus:ring-[#10B981]/20',
            'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400',
            Boolean(leftIcon) && 'pl-10',
            Boolean(rightIcon) && 'pr-10',
            className,
          )}
          {...props}
        />
        {rightIcon && (
          <span className="absolute right-3 text-[#64748B]">{rightIcon}</span>
        )}
      </div>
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
