import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useAppSettings } from '../../core/context/AppSettingsContext';
import { cn } from '../../core/utils/cn';

export type ToastTone = 'info' | 'success' | 'error';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  action?: ToastAction;
}

interface ToastContextValue {
  showToast: (
    message: string,
    tone?: ToastTone,
    durationMs?: number,
    action?: ToastAction
  ) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { t } = useAppSettings();
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef<Map<number, number>>(new Map());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'info', durationMs = 3200, action?: ToastAction) => {
      const id = nextId.current++;
      setItems((prev) => [...prev.slice(-2), { id, message, tone, action }]);
      const timer = window.setTimeout(() => {
        dismiss(id);
      }, durationMs);
      timers.current.set(id, timer);
    },
    [dismiss]
  );

  useEffect(() => {
    const currentTimers = timers.current;
    return () => {
      currentTimers.forEach((timer) => window.clearTimeout(timer));
      currentTimers.clear();
    };
  }, []);

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--nav-mobile-height)+14px+env(safe-area-inset-bottom,0px))] lg:bottom-6 z-50 flex flex-col items-center gap-2 px-4"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role="status"
            className={cn(
              'animate-yal-sheet pointer-events-auto flex items-center gap-3 w-full max-w-md rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3 text-sm text-[var(--text-primary)] shadow-lg'
            )}
          >
            {item.tone === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
            )}
            {item.tone === 'error' && (
              <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
            )}
            {item.tone === 'info' && (
              <Info className="w-4 h-4 text-[var(--accent)] shrink-0" />
            )}
            <span className="flex-1 leading-snug">{item.message}</span>
            {item.action && (
              <button
                type="button"
                onClick={() => {
                  item.action?.onClick();
                  dismiss(item.id);
                }}
                className="yal-focus shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                {item.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label={t('common.close')}
              className="min-h-[32px] min-w-[32px] -me-1 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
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
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}
