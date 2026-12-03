"use client";

import React from "react";
import { CircleCheck, CircleX, Info, TriangleAlert, X } from "lucide-react";

export type ToastType = "success" | "error" | "warning" | "info";

export interface ToastItem {
  id: string;
  title: string;
  message?: string;
  type: ToastType;
}

const STYLES: Record<ToastType, string> = {
  success:
    "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/90 dark:text-emerald-100",
  error:
    "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/90 dark:text-rose-100",
  warning:
    "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/90 dark:text-amber-100",
  info: "border-teal-200 bg-teal-50 text-teal-950 dark:border-teal-800/70 dark:bg-teal-950/90 dark:text-teal-100",
};

const ICONS: Record<ToastType, React.ReactNode> = {
  success: <CircleCheck className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />,
  error: <CircleX className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />,
  warning: <TriangleAlert className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />,
  info: <Info className="h-5 w-5 shrink-0 text-teal-600 dark:text-teal-400" />,
};

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="no-print fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`flex items-start gap-3 rounded-xl border p-3.5 shadow-lg backdrop-blur transition-all ${STYLES[toast.type]}`}
        >
          {ICONS[toast.type]}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-5">{toast.title}</p>
            {toast.message && (
              <p className="mt-0.5 text-xs opacity-90 leading-relaxed">{toast.message}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
            className="rounded-md p-1 opacity-70 hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
