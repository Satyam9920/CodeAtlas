import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

const MODAL_WIDTHS = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
} as const;

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className="fixed inset-0 bg-[#101522]/80 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={cn(
          'relative z-10 w-full rounded-xl border border-[#29364B] bg-[#192235] shadow-dialog',
          MODAL_WIDTHS[size],
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#29364B] px-5 py-4">
          <div>
            <h2 id="modal-title" className="font-display text-base font-semibold text-[#E9EDF5]">
              {title}
            </h2>
            {description && <p className="mt-1 text-xs text-[#8793A8]">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1 text-[#8793A8] transition-colors hover:bg-[#29364B]/60 hover:text-[#E9EDF5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 py-4 text-sm text-[#E9EDF5]">{children}</div>

        {footer && (
          <div className="flex items-center justify-end gap-2.5 rounded-b-xl border-t border-[#29364B] bg-[#141C2D] px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
