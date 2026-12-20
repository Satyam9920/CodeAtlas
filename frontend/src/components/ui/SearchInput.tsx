import { forwardRef, type InputHTMLAttributes } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface SearchInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  shortcutHint?: string;
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { value, onChange, placeholder = 'Search nodes, files, or symbols...', shortcutHint, className, ...props },
  ref,
) {
  return (
    <div className={cn('relative flex items-center', className)}>
      <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#8793A8]" aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={props['aria-label'] ?? placeholder}
        className={cn(
          'h-9 w-full rounded-md border border-[#29364B] bg-[#101522] pl-9 pr-14 text-sm text-[#E9EDF5]',
          'placeholder:text-[#8793A8]/70 transition-colors duration-150',
          'hover:border-[#3A4C69] focus:border-[#528BFF] focus:outline-none focus:ring-1 focus:ring-[#528BFF]/40',
          '[&::-webkit-search-cancel-button]:appearance-none',
        )}
        {...props}
      />
      <div className="absolute right-2.5 flex items-center gap-1.5">
        {value ? (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Clear search"
            className="rounded p-0.5 text-[#8793A8] hover:bg-[#192235] hover:text-[#E9EDF5]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          shortcutHint && (
            <kbd className="hidden sm:inline-flex items-center rounded border border-[#29364B] bg-[#192235] px-1.5 py-0.5 font-mono text-[10px] text-[#8793A8]">
              {shortcutHint}
            </kbd>
          )
        )}
      </div>
    </div>
  );
});
