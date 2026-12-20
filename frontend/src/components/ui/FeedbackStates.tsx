import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import { cn } from '@/utils/cn';
import { Button } from './Button';

export function Spinner({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const dims = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-7 w-7' : 'h-5 w-5';
  return <Loader2 className={cn('animate-spin text-[#528BFF]', dims, className)} aria-hidden="true" />;
}

export function LoadingState({
  label = 'Loading analysis data...',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-lg border border-[#29364B] bg-[#192235] px-6 py-12 text-center',
        className,
      )}
    >
      <Spinner size="lg" />
      <p className="text-sm text-[#8793A8]">{label}</p>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-lg border border-dashed border-[#29364B] bg-[#192235]/60 px-6 py-12 text-center',
        className,
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-[#29364B] bg-[#101522] text-[#8793A8]">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <h3 className="font-display text-base font-semibold text-[#E9EDF5]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#8793A8]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  code,
  onRetry,
  className,
}: {
  title?: string;
  message: string;
  code?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-start gap-3 rounded-lg border border-[#E55353]/40 bg-[#E55353]/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#E55353]" aria-hidden="true" />
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-display text-sm font-semibold text-[#E9EDF5]">{title}</h4>
            {code && (
              <span className="rounded border border-[#E55353]/40 bg-[#101522] px-1.5 py-0.5 font-mono text-[11px] text-[#F28B8B]">
                {code}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#E9EDF5]/85">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
        >
          Retry
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-md bg-[#29364B]/60', className)}
    />
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-lg border border-[#29364B] bg-[#192235] p-5">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="mt-3 h-7 w-20" />
      <Skeleton className="mt-4 h-3 w-48" />
    </div>
  );
}

export function SkeletonTable({ rows = 4 }: { rows?: number }) {
  return (
    <div className="rounded-lg border border-[#29364B] bg-[#192235] p-4 space-y-3">
      <Skeleton className="h-8 w-full" />
      {Array.from({ length: rows }).map((_, idx) => (
        <Skeleton key={idx} className="h-10 w-full" />
      ))}
    </div>
  );
}
