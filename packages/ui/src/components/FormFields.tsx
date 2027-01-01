import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '../lib/cn.js';

const fieldBaseClass =
  'w-full rounded-xl border border-jd-border bg-white px-3.5 py-2.5 text-sm text-jd-ink placeholder:text-jd-muted/65 shadow-[0_1px_2px_rgba(23,76,117,0.03)] transition-all duration-150 focus:border-jd-blue focus:outline-none focus:ring-4 focus:ring-jd-sky/25 disabled:cursor-not-allowed disabled:bg-jd-ice/50';

export interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

export function FormField({
  id,
  label,
  required,
  hint,
  error,
  children,
  className,
}: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-xs font-bold tracking-wide text-jd-deep uppercase">
        {label}
        {required ? (
          <span className="ml-1 text-red-600" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-xs text-jd-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { hasError?: boolean }
>(({ className, hasError, ...props }, ref) => (
  <input
    ref={ref}
    aria-invalid={hasError || undefined}
    className={cn(
      fieldBaseClass,
      hasError && 'border-red-500 focus:border-red-600 focus:ring-red-200',
      className,
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { hasError?: boolean }
>(({ className, hasError, ...props }, ref) => (
  <textarea
    ref={ref}
    aria-invalid={hasError || undefined}
    className={cn(
      fieldBaseClass,
      'min-h-[110px] resize-y',
      hasError && 'border-red-500 focus:border-red-600 focus:ring-red-200',
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement> & { hasError?: boolean }
>(({ className, hasError, children, ...props }, ref) => (
  <select
    ref={ref}
    aria-invalid={hasError || undefined}
    className={cn(
      fieldBaseClass,
      hasError && 'border-red-500 focus:border-red-600 focus:ring-red-200',
      className,
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = 'Select';
