"use client";

import React from "react";
import { TriangleAlert } from "lucide-react";
import { Modal } from "@/components/ui/Modal";

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning" | "primary";
}

interface ConfirmDialogProps extends ConfirmDialogOptions {
  open: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const buttonStyle =
    tone === "danger"
      ? "bg-rose-600 hover:bg-rose-700 text-white focus:ring-rose-500"
      : tone === "warning"
        ? "bg-amber-600 hover:bg-amber-700 text-white focus:ring-amber-500"
        : "bg-teal-700 hover:bg-teal-800 text-white focus:ring-teal-500";

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      maxWidthClass="max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`rounded-lg px-4 py-2 text-sm font-semibold shadow-xs transition focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 ${buttonStyle}`}
          >
            {loading ? "Processing..." : confirmLabel}
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
            tone === "danger"
              ? "bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400"
              : tone === "warning"
                ? "bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400"
                : "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300"
          }`}
        >
          <TriangleAlert className="h-5 w-5" />
        </div>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {message}
        </p>
      </div>
    </Modal>
  );
}
