import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '@/utils/cn';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastItem extends Required<Omit<ToastInput, 'description'>> {
  id: string;
  description?: string;
}

interface ToastContextValue {
  notify: (toast: ToastInput) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_ICONS: Record<ToastVariant, ReactNode> = {
  info: <Info className="h-4 w-4 text-[#528BFF]" />,
  success: <CheckCircle2 className="h-4 w-4 text-[#54D6D0]" />,
  warning: <AlertTriangle className="h-4 w-4 text-[#F2B45C]" />,
  error: <AlertCircle className="h-4 w-4 text-[#E55353]" />,
};

const TOAST_BORDERS: Record<ToastVariant, string> = {
  info: 'border-[#528BFF]/40',
  success: 'border-[#54D6D0]/40',
  warning: 'border-[#F2B45C]/40',
  error: 'border-[#E55353]/50',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    ({ title, description, variant = 'info', durationMs = 4500 }: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, title, description, variant, durationMs }]);
      if (durationMs > 0) {
        window.setTimeout(() => dismiss(id), durationMs);
      }
    },
    [dismiss],
  );

  const value = useMemo(() => ({ notify, dismiss }), [notify, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-lg border bg-[#192235] p-3.5 shadow-dialog',
              TOAST_BORDERS[toast.variant],
            )}
          >
            <span className="mt-0.5 shrink-0">{TOAST_ICONS[toast.variant]}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#E9EDF5]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-[#8793A8]">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-[#8793A8] hover:bg-[#29364B]/60 hover:text-[#E9EDF5]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside a ToastProvider.');
  }
  return ctx;
}
