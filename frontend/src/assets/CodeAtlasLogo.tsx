import { cn } from '@/utils/cn';

export interface CodeAtlasLogoProps {
  compact?: boolean;
  showTagline?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const ICON_SIZES = {
  sm: 24,
  md: 30,
  lg: 40,
} as const;

/**
 * Geometric CodeAtlas brand mark built from connected nodes and directional structural vectors.
 * Intentionally avoids generic code brackets and letter monograms.
 */
export function CodeAtlasLogo({
  compact = false,
  showTagline = false,
  size = 'md',
  className,
}: CodeAtlasLogoProps) {
  const dim = ICON_SIZES[size];

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        width={dim}
        height={dim}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="33"
          height="33"
          rx="8"
          fill="#192235"
          stroke="#29364B"
          strokeWidth="1.25"
        />
        {/* Structural atlas edges */}
        <path
          d="M10.5 11.5L18 8.5L26 14L22.5 24.5L11.5 22.5L10.5 11.5Z"
          stroke="#29364B"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <line x1="10.5" y1="11.5" x2="22.5" y2="24.5" stroke="#528BFF" strokeWidth="1.5" />
        <line x1="18" y1="8.5" x2="11.5" y2="22.5" stroke="#54D6D0" strokeWidth="1.35" strokeOpacity="0.85" />
        <line x1="26" y1="14" x2="11.5" y2="22.5" stroke="#9878FF" strokeWidth="1.35" strokeOpacity="0.8" />

        {/* Connected structural nodes */}
        <circle cx="18" cy="8.5" r="2.4" fill="#54D6D0" />
        <circle cx="10.5" cy="11.5" r="2.6" fill="#528BFF" />
        <circle cx="26" cy="14" r="2.4" fill="#9878FF" />
        <circle cx="11.5" cy="22.5" r="2.3" fill="#E9EDF5" />
        <circle cx="22.5" cy="24.5" r="2.7" fill="#528BFF" stroke="#101522" strokeWidth="1" />
      </svg>

      {!compact && (
        <div className="flex flex-col leading-none">
          <span
            className={cn(
              'font-display font-bold tracking-[0.12em] text-[#E9EDF5]',
              size === 'sm' && 'text-xs',
              size === 'md' && 'text-sm',
              size === 'lg' && 'text-lg',
            )}
          >
            CODEATLAS
          </span>
          {showTagline && (
            <span className="mt-1 font-mono text-[10px] tracking-[0.14em] text-[#8793A8]">
              UNDERSTAND THE STRUCTURE. TRACE THE IMPACT.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
