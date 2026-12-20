import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

export interface FilterGroupProps {
  label?: string;
  options: FilterOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
  multiple?: boolean;
  className?: string;
}

export function FilterGroup({
  label,
  options,
  selected,
  onChange,
  multiple = true,
  className,
}: FilterGroupProps) {
  const toggle = (value: string) => {
    if (!multiple) {
      onChange([value]);
      return;
    }
    if (selected.includes(value)) {
      onChange(selected.filter((item) => item !== value));
    } else {
      onChange([...selected, value]);
    }
  };

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {label && (
        <span className="text-xs font-medium uppercase tracking-wider text-[#8793A8]">
          {label}
        </span>
      )}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
        {options.map((opt) => {
          const active = selected.includes(opt.value);
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(opt.value)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors duration-150',
                active
                  ? 'border-[#528BFF]/60 bg-[#528BFF]/15 text-[#E9EDF5]'
                  : 'border-[#29364B] bg-[#101522] text-[#8793A8] hover:border-[#3A4C69] hover:text-[#E9EDF5]',
              )}
            >
              <span>{opt.label}</span>
              {opt.count !== undefined && (
                <span className="font-mono text-[11px] text-[#8793A8]">{opt.count}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function FilterBar({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-lg border border-[#29364B] bg-[#192235] px-4 py-3',
        className,
      )}
    >
      {children}
    </div>
  );
}
