"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  CircleAlert,
  Database,
  HardDriveUpload,
  Sparkles,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useHrms } from "@/context/HrmsContext";

export function DatabaseMigrationModal() {
  const {
    sessionUser,
    storageMode,
    dbEmpty,
    dbError,
    migrationModalOpen,
    setMigrationModalOpen,
    readBrowserBackupSnapshot,
    migrateToSupabase,
    actionLoading,
  } = useHrms();

  const [lastResult, setLastResult] = useState<{
    ok: boolean;
    summary?: Record<string, { imported: number; skipped: number }>;
    errors?: string[];
    error?: string;
  } | null>(null);

  const backup = useMemo(
    () => (migrationModalOpen ? readBrowserBackupSnapshot() : { exists: false, state: null }),
    [migrationModalOpen, readBrowserBackupSnapshot]
  );

  const isAdmin = sessionUser?.role === "HR_ADMIN";

  const handleRunMigration = async (seedDefaults: boolean) => {
    setLastResult(null);
    const res = await migrateToSupabase({ seedDefaults });
    setLastResult(res);
  };

  return (
    <Modal
      open={migrationModalOpen}
      onClose={() => setMigrationModalOpen(false)}
      title="Supabase PostgreSQL Storage & Demo Migration"
      subtitle="Safely migrate browser localStorage demo records into Supabase PostgreSQL without deleting local browser backups."
      maxWidthClass="max-w-xl"
      footer={
        <>
          <button
            type="button"
            onClick={() => setMigrationModalOpen(false)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
          >
            Close
          </button>
          {isAdmin && storageMode === "supabase" && (
            <>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleRunMigration(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-900 hover:bg-teal-100 disabled:opacity-50 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900/60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Seed Default Demo Dataset
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleRunMigration(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#064e3b] to-[#0d9488] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
              >
                <HardDriveUpload className="h-3.5 w-3.5" />
                {actionLoading ? "Migrating..." : "Migrate Browser Data to Supabase"}
              </button>
            </>
          )}
        </>
      }
    >
      <div className="space-y-4 text-xs">
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex items-center gap-2.5">
            <Database className="h-4.5 w-4.5 text-teal-600 dark:text-teal-400" />
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Active Storage Engine
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {storageMode === "supabase"
                  ? dbEmpty
                    ? "Connected to Supabase PostgreSQL (database is currently empty — run migration or seed below)"
                    : "Connected & synced with Supabase PostgreSQL"
                  : storageMode === "supabase_error"
                    ? `Supabase connection error: ${dbError ?? "Check .env.local and SQL migrations"}`
                    : "Browser localStorage fallback (set NEXT_PUBLIC_SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY in .env.local)"}
              </p>
            </div>
          </div>
          <StatusBadge
            label={
              storageMode === "supabase"
                ? "Supabase Connected"
                : storageMode === "supabase_error"
                  ? "DB Error"
                  : "Local Fallback"
            }
            tone={
              storageMode === "supabase"
                ? "green"
                : storageMode === "supabase_error"
                  ? "red"
                  : "amber"
            }
          />
        </div>

        <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            Browser Storage Snapshot (`hrms_demo_workspace_v1`)
          </p>
          {backup.exists && backup.state ? (
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                <p className="text-slate-500">Employees</p>
                <p className="font-bold tabular-nums">{backup.state.employees.length}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                <p className="text-slate-500">Attendance</p>
                <p className="font-bold tabular-nums">{backup.state.attendanceRecords.length}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                <p className="text-slate-500">Leave Requests</p>
                <p className="font-bold tabular-nums">{backup.state.leaveRequests.length}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                <p className="text-slate-500">Payroll Rows</p>
                <p className="font-bold tabular-nums">{backup.state.payrollEntries.length}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                <p className="text-slate-500">Onboarding Docs</p>
                <p className="font-bold tabular-nums">{backup.state.onboardingDocs.length}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                <p className="text-slate-500">Induction Tasks</p>
                <p className="font-bold tabular-nums">{backup.state.inductionTasks.length}</p>
              </div>
            </div>
          ) : (
            <p className="mt-1 text-slate-500 dark:text-slate-400">
              No custom edits detected in `localStorage`; clicking <strong>Seed Default Demo Dataset</strong> imports the 10 built-in demo employees cleanly.
            </p>
          )}
          <p className="mt-2.5 text-[11px] text-emerald-700 dark:text-emerald-400">
            Safe idempotent import: existing PostgreSQL records matching ID, Employee ID, Email, Date, or Salary Month are skipped automatically, and browser data is never deleted.
          </p>
        </div>

        {lastResult && (
          <div
            className={`rounded-xl border p-3.5 ${
              lastResult.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
                : "border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              {lastResult.ok ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <CircleAlert className="h-4 w-4 text-rose-600" />
              )}
              <span>
                {lastResult.ok
                  ? "Migration completed cleanly into Supabase PostgreSQL"
                  : lastResult.error || "Migration encountered partial errors"}
              </span>
            </div>

            {lastResult.summary && (
              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {Object.entries(lastResult.summary).map(([table, cnt]) => (
                  <div
                    key={table}
                    className="rounded-lg bg-white/80 px-2.5 py-1.5 dark:bg-slate-900/60"
                  >
                    <p className="font-mono text-[10px] uppercase opacity-75">{table}</p>
                    <p className="font-semibold tabular-nums">
                      +{cnt.imported} added · {cnt.skipped} skipped
                    </p>
                  </div>
                ))}
              </div>
            )}

            {lastResult.errors && lastResult.errors.length > 0 && (
              <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px]">
                {lastResult.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
