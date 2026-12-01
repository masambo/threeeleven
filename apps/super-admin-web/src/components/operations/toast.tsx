"use client";

import { CheckCircle2, X, XCircle } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

type ToastTone = "success" | "error";
type Toast = { id: number; tone: ToastTone; message: string };

type ToastContextValue = {
  showToast: (message: string, tone?: ToastTone) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, tone: ToastTone = "success") => {
      const id = nextId.current++;
      setToasts((current) => [...current.slice(-3), { id, message, tone }]);
      window.setTimeout(() => dismiss(id), tone === "error" ? 8000 : 4000);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[1000] flex flex-col items-end gap-2 sm:left-auto sm:w-96"
      >
        {toasts.map((toast) => (
          <div
            className={`pointer-events-auto flex w-full items-start gap-3 rounded-xl border bg-white p-3 text-sm shadow-lg ${
              toast.tone === "error"
                ? "border-red-200 text-red-800"
                : "border-green-200 text-green-800"
            }`}
            key={toast.id}
            role={toast.tone === "error" ? "alert" : "status"}
          >
            {toast.tone === "error" ? (
              <XCircle aria-hidden className="mt-0.5 shrink-0 text-red-500" size={18} />
            ) : (
              <CheckCircle2 aria-hidden className="mt-0.5 shrink-0 text-green-600" size={18} />
            )}
            <p className="flex-1 leading-snug">{toast.message}</p>
            <button
              aria-label="Dismiss"
              className="shrink-0 rounded p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              onClick={() => dismiss(toast.id)}
              type="button"
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (value === null) {
    throw new Error("useToast must be used inside <ToastProvider>");
  }
  return value;
}

/** Turns a Convex/server error into a sentence an admin can act on. */
export function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  // Convex wraps server errors as "[CONVEX M(...)] [Request ID: ...] Server Error\nUncaught Error: <message>\n    at ..."
  const uncaught = raw.match(/Uncaught Error:\s*(.+)/);
  const message = (uncaught?.[1] ?? raw).split("\n")[0].trim();
  return message.length > 0 ? message : "Something went wrong. Please try again.";
}

/**
 * Runs one action at a time with a busy flag, showing a toast on success
 * (when `successMessage` is given) or on failure.
 */
export function useAction() {
  const { showToast } = useToast();
  const [isRunning, setIsRunning] = useState(false);
  const running = useRef(false);

  const run = useCallback(
    async <T,>(
      action: () => Promise<T>,
      successMessage?: string,
    ): Promise<T | undefined> => {
      if (running.current) {
        return undefined;
      }
      running.current = true;
      setIsRunning(true);
      try {
        const result = await action();
        if (successMessage) showToast(successMessage, "success");
        return result;
      } catch (error) {
        showToast(errorMessage(error), "error");
        return undefined;
      } finally {
        running.current = false;
        setIsRunning(false);
      }
    },
    [showToast],
  );

  return { run, isRunning };
}
