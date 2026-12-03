"use client";

import React from "react";

type BadgeTone = "green" | "red" | "amber" | "blue" | "indigo" | "slate" | "teal";

const TONES: Record<BadgeTone, string> = {
  green:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-500/30",
  red: "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/70 dark:text-rose-300 dark:ring-rose-500/30",
  amber:
    "bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-500/30",
  blue: "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-950/70 dark:text-sky-300 dark:ring-sky-500/30",
  indigo:
    "bg-indigo-50 text-indigo-700 ring-indigo-600/20 dark:bg-indigo-950/70 dark:text-indigo-300 dark:ring-indigo-500/30",
  teal: "bg-teal-50 text-teal-700 ring-teal-600/20 dark:bg-teal-950/70 dark:text-teal-300 dark:ring-teal-500/30",
  slate:
    "bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40",
};

const LABEL_TO_TONE: Record<string, BadgeTone> = {
  Active: "green",
  Present: "green",
  P: "green",
  Approved: "green",
  Finalized: "green",
  Verified: "green",
  Completed: "green",
  "HR_ADMIN": "teal",
  "HR Admin": "teal",
  MANAGER: "amber",
  Manager: "amber",
  EMPLOYEE: "slate",
  Employee: "slate",
  Late: "amber",
  L: "amber",
  Pending: "amber",
  Received: "blue",
  "Half-Day": "blue",
  HD: "blue",
  "HD_LE": "blue",
  "P_WO": "teal",
  Leave: "teal",
  LE: "teal",
  Draft: "slate",
  Inactive: "slate",
  "Weekly Off": "slate",
  WO: "slate",
  "Public Holiday": "blue",
  PH: "blue",
  Absent: "red",
  A: "red",
  Rejected: "red",
  Cancelled: "slate",
  Exited: "red",
  DEMO: "amber",
};

export function StatusBadge({
  label,
  tone,
  className = "",
}: {
  label: string;
  tone?: BadgeTone;
  className?: string;
}) {
  const resolved = tone ?? LABEL_TO_TONE[label] ?? "slate";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[resolved]} ${className}`}
    >
      {label}
    </span>
  );
}
