import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export type BadgeVariant = 'default' | 'blue' | 'violet' | 'cyan' | 'amber' | 'danger' | 'success';

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  default: 'border-[#29364B] bg-[#101522] text-[#8793A8]',
  blue: 'border-[#528BFF]/35 bg-[#528BFF]/15 text-[#8FB5FF]',
  violet: 'border-[#9878FF]/35 bg-[#9878FF]/15 text-[#BBA4FF]',
  cyan: 'border-[#54D6D0]/35 bg-[#54D6D0]/15 text-[#7AE4DF]',
  amber: 'border-[#F2B45C]/35 bg-[#F2B45C]/15 text-[#F2B45C]',
  danger: 'border-[#E55353]/40 bg-[#E55353]/15 text-[#F28B8B]',
  success: 'border-[#54D6D0]/35 bg-[#54D6D0]/12 text-[#54D6D0]',
};

export interface BadgeProps {
  variant?: BadgeVariant;
  mono?: boolean;
  children: ReactNode;
  className?: string;
}

export function Badge({ variant = 'default', mono = false, children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium',
        mono && 'font-mono text-[11px]',
        BADGE_CLASSES[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

export type StatusTone = 'UP' | 'COMPLETED' | 'RUNNING' | 'PENDING' | 'DEGRADED' | 'FAILED' | 'DOWN';

const STATUS_STYLE: Record<StatusTone, { variant: BadgeVariant; dot: string; pulse?: boolean }> = {
  UP: { variant: 'cyan', dot: 'bg-[#54D6D0]' },
  COMPLETED: { variant: 'cyan', dot: 'bg-[#54D6D0]' },
  RUNNING: { variant: 'blue', dot: 'bg-[#528BFF]', pulse: true },
  PENDING: { variant: 'default', dot: 'bg-[#8793A8]' },
  DEGRADED: { variant: 'amber', dot: 'bg-[#F2B45C]' },
  FAILED: { variant: 'danger', dot: 'bg-[#E55353]' },
  DOWN: { variant: 'danger', dot: 'bg-[#E55353]' },
};

export function StatusIndicator({
  status,
  label,
  className,
}: {
  status: StatusTone;
  label?: string;
  className?: string;
}) {
  const cfg = STATUS_STYLE[status] ?? STATUS_STYLE.PENDING;
  return (
    <Badge variant={cfg.variant} mono className={className}>
      <span
        className={cn('h-1.5 w-1.5 rounded-full', cfg.dot, cfg.pulse && 'animate-pulse')}
        aria-hidden="true"
      />
      <span>{label ?? status}</span>
    </Badge>
  );
}
