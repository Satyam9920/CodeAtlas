import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: ReactNode;
  rightElement?: ReactNode;
  mono?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, leftIcon, rightElement, mono = false, className, id, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-xs font-medium text-[#E9EDF5]">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3 text-[#8793A8]">{leftIcon}</span>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          className={cn(
            'h-9 w-full rounded-md border bg-[#101522] px-3 text-sm text-[#E9EDF5] placeholder:text-[#8793A8]/70',
            'transition-colors duration-150 focus:outline-none focus:ring-1',
            error
              ? 'border-[#E55353] focus:border-[#E55353] focus:ring-[#E55353]/40'
              : 'border-[#29364B] hover:border-[#3A4C69] focus:border-[#528BFF] focus:ring-[#528BFF]/40',
            leftIcon && 'pl-9',
            rightElement && 'pr-9',
            mono && 'font-mono text-xs',
            className,
          )}
          {...props}
        />
        {rightElement && <div className="absolute right-2.5 flex items-center">{rightElement}</div>}
      </div>
      {error ? (
        <p className="text-xs text-[#F28B8B]" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-[#8793A8]">{hint}</p>
      )}
    </div>
  );
});
