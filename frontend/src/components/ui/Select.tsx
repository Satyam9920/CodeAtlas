import { forwardRef, useId, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  label?: string;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, options, placeholder, error, className, id, ...props },
  ref,
) {
  const generatedId = useId();
  const selectId = id ?? generatedId;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={selectId} className="text-xs font-medium text-[#E9EDF5]">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          aria-invalid={Boolean(error)}
          className={cn(
            'h-9 w-full appearance-none rounded-md border bg-[#101522] pl-3 pr-8 text-sm text-[#E9EDF5]',
            'transition-colors duration-150 focus:outline-none focus:ring-1',
            error
              ? 'border-[#E55353] focus:border-[#E55353] focus:ring-[#E55353]/40'
              : 'border-[#29364B] hover:border-[#3A4C69] focus:border-[#528BFF] focus:ring-[#528BFF]/40',
            className,
          )}
          {...props}
        >
          {placeholder && (
            <option value="" className="bg-[#192235] text-[#8793A8]">
              {placeholder}
            </option>
          )}
          {options.map((opt) => (
            <option
              key={opt.value}
              value={opt.value}
              disabled={opt.disabled}
              className="bg-[#192235] text-[#E9EDF5]"
            >
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8793A8]"
          aria-hidden="true"
        />
      </div>
      {error && (
        <p className="text-xs text-[#F28B8B]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
});
