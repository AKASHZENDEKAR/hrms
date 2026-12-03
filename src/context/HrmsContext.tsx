"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ConfirmDialog, type ConfirmDialogOptions } from "@/components/ui/ConfirmDialog";
import { ClickHighlightLayer } from "@/components/ui/ClickHighlightLayer";
import { ToastContainer, type ToastItem, type ToastType } from "@/components/ui/Toast";
import { maskEmployeeForRole } from "@/lib/hrms-engine";
import { createInitialHrmsState } from "@/lib/seed-data";
import type { EmployeePayloadInput } from "@/lib/validators";
import type {
  AttendanceEvent,
  AttendanceRecord,
  AttendanceStatus,
  AuditLogEntry,
  CheckSource,
  Employee,
  HrmsState,
  InductionTask,
  LeaveEntitlement,
  LeaveRequest,
  LeaveStatus,
  LeaveType,
  OnboardingDocument,
  PayrollConfig,
  PayrollEntry,
  PublicHoliday,
  SessionUser,
  WorkingDayPolicy,
} from "@/types/hrms";

export type NavTab =
  | "dashboard"
  | "employees"
  | "attendance"
  | "leave"
  | "payroll"
  | "onboarding"
  | "reports"
  | "evaluation";

export type StorageMode = "local_fallback" | "supabase" | "supabase_error";

export interface MigrationSummaryResult {
  ok: boolean;
  summary?: Record<string, { imported: number; skipped: number }>;
  errors?: string[];
  error?: string;
}

const WORKSPACE_STORAGE_KEY = "hrms_demo_workspace_v1";
const THEME_STORAGE_KEY = "hrms_demo_theme";

interface ApiErrorPayload {
  error?: string;
  fieldErrors?: Record<string, string>;
}

interface HrmsContextValue {
  sessionUser: SessionUser | null;
  authLoading: boolean;
  actionLoading: boolean;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  storageMode: StorageMode;
  dbEmpty: boolean;
  dbError: string | null;
  migrationModalOpen: boolean;
  setMigrationModalOpen: (open: boolean) => void;
  readBrowserBackupSnapshot: () => { exists: boolean; state: HrmsState | null };
  migrateToSupabase: (opts: { seedDefaults: boolean }) => Promise<MigrationSummaryResult>;
  state: HrmsState;
  visibleEmployees: Employee[];
  notify: (title: string, type?: ToastType, message?: string) => void;
  confirm: (options: ConfirmDialogOptions) => Promise<boolean>;
  login: (identifier: string, passcode: string) => Promise<{ ok: boolean; error?: string }>;
  logout: (clearWorkspaceCache?: boolean) => Promise<void>;
  resetDemoWorkspace: () => void;
  markAllNotificationsRead: () => void;
  sendMockWelcomeEmails: (employeeIds: string[]) => void;
  addEmployee: (
    input: EmployeePayloadInput
  ) => Promise<{
    ok: boolean;
    employee?: Employee;
    error?: string;
    fieldErrors?: Record<string, string>;
  }>;
  updateEmployee: (
    id: string,
    input: EmployeePayloadInput
  ) => Promise<{ ok: boolean; error?: string; fieldErrors?: Record<string, string> }>;
  deleteEmployees: (ids: string[]) => Promise<boolean>;
  importEmployees: (
    rows: EmployeePayloadInput[]
  ) => Promise<{ ok: boolean; importedCount: number; skippedCount: number; error?: string }>;
  recordAttendanceEvent: (params: {
    employee: Employee;
    date: string;
    type: "check_in" | "check_out";
    timeLocal: string;
    source: CheckSource;
  }) => Promise<boolean>;
  markAttendanceCells: (
    updates: Array<{
      employee: Employee;
      date: string;
      status: AttendanceStatus;
      note?: string;
      confirmWeekendOverride?: boolean;
    }>
  ) => Promise<boolean>;
  updateWorkingPolicy: (policy: WorkingDayPolicy) => Promise<boolean>;
  updateHolidays: (holidays: PublicHoliday[]) => Promise<boolean>;
  applyLeave: (params: {
    employee: Employee;
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    isHalfDay: boolean;
    reason: string;
    submitAs: "Draft" | "Pending";
  }) => Promise<{ ok: boolean; error?: string; fieldErrors?: Record<string, string> }>;
  transitionLeave: (params: {
    leaveId: string;
    targetStatus: LeaveStatus;
    reviewerComment?: string;
  }) => Promise<boolean>;
  calculatePayroll: (month: string, lopOverrides?: Record<string, number>) => Promise<boolean>;
  finalizePayroll: (month: string) => Promise<boolean>;
  unlockPayroll: (month: string) => Promise<boolean>;
  updatePayrollConfig: (config: PayrollConfig) => Promise<boolean>;
  updateOnboardingDoc: (params: {
    docId: string;
    employee: Employee;
    status: OnboardingDocument["status"];
    fileName?: string;
  }) => Promise<boolean>;
  toggleInductionTask: (params: {
    task: InductionTask;
    employee: Employee;
  }) => Promise<boolean>;
  updateEvaluation: (params: {
    id: string;
    response?: string;
    reviewerScore?: number;
    reviewerNotes?: string;
    maxScore: number;
  }) => Promise<boolean>;
}

const HrmsContext = createContext<HrmsContextValue | null>(null);

export function useHrms(): HrmsContextValue {
  const ctx = useContext(HrmsContext);
  if (!ctx) {
    throw new Error("useHrms must be used inside HrmsProvider");
  }
  return ctx;
}

function loadStoredState(): HrmsState {
  if (typeof window === "undefined") return createInitialHrmsState();
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return createInitialHrmsState();
    const parsed = JSON.parse(raw) as HrmsState;
    if (!parsed || !Array.isArray(parsed.employees) || !parsed.workingDayPolicy) {
      return createInitialHrmsState();
    }
    return parsed;
  } catch {
    return createInitialHrmsState();
  }
}

export function HrmsProvider({ children }: { children: React.ReactNode }) {
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [storageMode, setStorageMode] = useState<StorageMode>("local_fallback");
  const [dbEmpty, setDbEmpty] = useState<boolean>(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [migrationModalOpen, setMigrationModalOpen] = useState<boolean>(false);
  const [state, setState] = useState<HrmsState>(() => createInitialHrmsState());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    options: ConfirmDialogOptions;
  }>({
    open: false,
    options: { title: "", message: "" },
  });

  const confirmResolverRef = useRef<((value: boolean) => void) | null>(null);
  const hydratedRef = useRef(false);

  const notify = useCallback((title: string, type: ToastType = "info", message?: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const confirm = useCallback((options: ConfirmDialogOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      if (confirmResolverRef.current) {
        confirmResolverRef.current(false);
      }
      confirmResolverRef.current = resolve;
      setConfirmState({ open: true, options });
    });
  }, []);

  const resolveConfirm = useCallback((accepted: boolean) => {
    setConfirmState((prev) => ({ ...prev, open: false }));
    if (confirmResolverRef.current) {
      confirmResolverRef.current(accepted);
      confirmResolverRef.current = null;
    }
  }, []);

  const readBrowserBackupSnapshot = useCallback((): {
    exists: boolean;
    state: HrmsState | null;
  } => {
    if (typeof window === "undefined") return { exists: false, state: null };
    try {
      const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
      if (!raw) return { exists: false, state: null };
      const parsed = JSON.parse(raw) as HrmsState;
      if (!parsed || !Array.isArray(parsed.employees)) return { exists: false, state: null };
      return { exists: true, state: parsed };
    } catch {
      return { exists: false, state: null };
    }
  }, []);

  const syncWorkspaceFromServer = useCallback(async () => {
    try {
      const res = await fetch("/api/workspace", { cache: "no-store" });
      const data = (await res.json()) as {
        mode?: StorageMode;
        database?: { configured?: boolean; connected?: boolean; error?: string };
        state?: HrmsState | null;
        isEmpty?: boolean;
        error?: string;
      };
      if (data.mode === "supabase" && data.state) {
        setStorageMode("supabase");
        setDbEmpty(Boolean(data.isEmpty));
        setDbError(null);
        setState(data.state);
        return "supabase" as const;
      }
      if (data.mode === "supabase_error") {
        setStorageMode("supabase_error");
        setDbError(data.error ?? data.database?.error ?? "Database unreachable.");
        return "supabase_error" as const;
      }
      setStorageMode("local_fallback");
      setDbEmpty(false);
      setDbError(null);
      setState(loadStoredState());
      return "local_fallback" as const;
    } catch {
      setStorageMode("local_fallback");
      setState(loadStoredState());
      return "local_fallback" as const;
    }
  }, []);

  // Hydrate theme, workspace state, and active server session on mount
  useEffect(() => {
    let prefersDark = false;
    try {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      prefersDark =
        savedTheme === "dark" ||
        (!savedTheme && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
    } catch {
      prefersDark = false;
    }
    setDarkMode(prefersDark);
    document.documentElement.classList.toggle("dark", prefersDark);

    hydratedRef.current = true;

    let cancelled = false;
    fetch("/api/auth/session")
      .then((res) => res.json())
      .then(async (data: { user?: SessionUser | null }) => {
        if (cancelled) return;
        const user = data.user ?? null;
        setSessionUser(user);
        if (user) {
          await syncWorkspaceFromServer();
        } else {
          try {
            const healthRes = await fetch("/api/health");
            const healthData = (await healthRes.json()) as {
              database?: { configured?: boolean; connected?: boolean; error?: string };
            };
            if (!cancelled && healthData.database?.configured) {
              setStorageMode(healthData.database.connected ? "supabase" : "supabase_error");
              setDbError(healthData.database.error ?? null);
            }
          } catch {
            // Keep default fallback
          }
          if (!cancelled) setState(loadStoredState());
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSessionUser(null);
          setState(loadStoredState());
        }
      })
      .finally(() => {
        if (!cancelled) setAuthLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [syncWorkspaceFromServer]);

  useEffect(() => {
    if (!hydratedRef.current || !sessionUser || storageMode !== "local_fallback") return;
    try {
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in constrained browsers
    }
  }, [state, sessionUser, storageMode]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  }, []);

  const appendAudit = useCallback((entry?: AuditLogEntry) => {
    if (!entry) return;
    setState((prev) => ({
      ...prev,
      auditLogs: [entry, ...prev.auditLogs].slice(0, 150),
    }));
  }, []);

  const login = useCallback(
    async (identifier: string, passcode: string) => {
      setActionLoading(true);
      try {
        const storedWorkspace = loadStoredState();
        const demoEmployees = storedWorkspace.employees.map((e) => ({
          id: e.id,
          employeeCode: e.employeeCode,
          name: e.name,
          email: e.email,
          departmentId: e.departmentId,
          designation: e.designation,
          status: e.status,
          demoPortalPasscode: e.demoPortalPasscode,
        }));
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier, passcode, demoEmployees }),
        });
        const data = (await res.json()) as { user?: SessionUser } & ApiErrorPayload;
        if (!res.ok || !data.user) {
          return { ok: false, error: data.error || "Sign-in failed." };
        }
        setSessionUser(data.user);
        await syncWorkspaceFromServer();
        setActiveTab("dashboard");
        notify(`Signed in as ${data.user.name}`, "success", `Role: ${data.user.role}`);
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error while signing in." };
      } finally {
        setActionLoading(false);
      }
    },
    [notify, syncWorkspaceFromServer]
  );

  const logout = useCallback(
    async (clearWorkspaceCache = true) => {
      setActionLoading(true);
      try {
        await fetch("/api/auth/logout", { method: "POST" });
      } finally {
        setSessionUser(null);
        if (clearWorkspaceCache && storageMode === "local_fallback") {
          try {
            window.localStorage.removeItem(WORKSPACE_STORAGE_KEY);
          } catch {
            // Ignore storage restriction
          }
          setState(createInitialHrmsState());
          notify("Signed out & cleared cached demo data", "info");
        } else {
          setState(createInitialHrmsState());
          notify("Session closed; browser backup preserved", "info");
        }
        setActionLoading(false);
      }
    },
    [notify, storageMode]
  );

  const migrateToSupabase = useCallback(
    async ({ seedDefaults }: { seedDefaults: boolean }): Promise<MigrationSummaryResult> => {
      setActionLoading(true);
      try {
        const snapshot = readBrowserBackupSnapshot();
        const res = await fetch("/api/migrate-demo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            seedDefaults,
            state: seedDefaults ? undefined : (snapshot.state ?? loadStoredState()),
          }),
        });
        const data = (await res.json()) as MigrationSummaryResult & {
          state?: HrmsState;
        };
        if (!res.ok) {
          notify("Supabase migration failed", "error", data.error);
          return { ok: false, error: data.error, errors: data.errors };
        }
        if (data.state) {
          setState(data.state);
          setDbEmpty(data.state.employees.length === 0);
        } else {
          await syncWorkspaceFromServer();
        }
        notify(
          "Migrated to Supabase PostgreSQL",
          "success",
          "Browser localStorage backup preserved safely."
        );
        return { ok: Boolean(data.ok), summary: data.summary, errors: data.errors };
      } catch {
        notify("Network error", "error", "Failed to migrate demo records.");
        return { ok: false, error: "Network error during migration." };
      } finally {
        setActionLoading(false);
      }
    },
    [notify, readBrowserBackupSnapshot, syncWorkspaceFromServer]
  );

  const resetDemoWorkspace = useCallback(() => {
    if (storageMode === "supabase") {
      void syncWorkspaceFromServer();
      notify("Refreshed workspace from Supabase PostgreSQL", "info");
      return;
    }
    const fresh = createInitialHrmsState();
    setState(fresh);
    try {
      window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore storage quota errors
    }
    notify("Demo workspace reset to default seed data", "info");
  }, [notify, storageMode, syncWorkspaceFromServer]);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
    if (storageMode === "supabase") {
      void fetch("/api/workspace", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_notifications_read" }),
      });
    }
  }, [storageMode]);

  const sendMockWelcomeEmails = useCallback(
    (employeeIds: string[]) => {
      if (employeeIds.length === 0 || !sessionUser) return;
      const entry: AuditLogEntry = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        actorId: sessionUser.employeeId,
        actorName: sessionUser.name,
        actorRole: sessionUser.role,
        action: "BULK_MOCK_EMAIL",
        entityType: "Employee",
        entityId: employeeIds.join(","),
        summary: `Simulated demo HR notice email queued for ${employeeIds.length} employee(s) (no external email sent)`,
      };
      appendAudit(entry);
      notify(
        `Simulated email queued for ${employeeIds.length} employee(s)`,
        "info",
        "Demo mode: no real external emails are sent."
      );
    },
    [appendAudit, notify, sessionUser]
  );

  const addEmployee = useCallback(
    async (input: EmployeePayloadInput) => {
      setActionLoading(true);
      try {
        const res = await fetch("/api/employees", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input, existingEmployees: state.employees }),
        });
        const data = (await res.json()) as {
          employee?: Employee;
          onboardingDocs?: OnboardingDocument[];
          inductionTasks?: InductionTask[];
          leaveEntitlement?: LeaveEntitlement;
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;

        if (!res.ok || !data.employee) {
          notify("Could not add employee", "error", data.error);
          return { ok: false, error: data.error, fieldErrors: data.fieldErrors };
        }

        setDbEmpty(false);
        setState((prev) => ({
          ...prev,
          employees: [...prev.employees, data.employee!],
          onboardingDocs: [...prev.onboardingDocs, ...(data.onboardingDocs ?? [])],
          inductionTasks: [...prev.inductionTasks, ...(data.inductionTasks ?? [])],
          leaveEntitlements: data.leaveEntitlement
            ? [...prev.leaveEntitlements, data.leaveEntitlement]
            : prev.leaveEntitlements,
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify("Employee added", "success", `${data.employee.name} (${data.employee.employeeCode}) + onboarding checklist created.`);
        return { ok: true, employee: data.employee };
      } catch {
        notify("Network error", "error", "Failed to save employee.");
        return { ok: false, error: "Network error" };
      } finally {
        setActionLoading(false);
      }
    },
    [notify, state.employees]
  );

  const updateEmployee = useCallback(
    async (id: string, input: EmployeePayloadInput) => {
      setActionLoading(true);
      try {
        const res = await fetch(`/api/employees/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input, existingEmployees: state.employees }),
        });
        const data = (await res.json()) as {
          employee?: Employee;
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;

        if (!res.ok || !data.employee) {
          notify("Update blocked", "error", data.error);
          return { ok: false, error: data.error, fieldErrors: data.fieldErrors };
        }

        setState((prev) => ({
          ...prev,
          employees: prev.employees.map((e) => (e.id === id ? data.employee! : e)),
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify("Employee updated", "success", `${data.employee.name} saved.`);
        return { ok: true };
      } catch {
        notify("Network error", "error", "Could not update employee.");
        return { ok: false, error: "Network error" };
      } finally {
        setActionLoading(false);
      }
    },
    [notify, state.employees]
  );

  const deleteEmployees = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return false;
      setActionLoading(true);
      try {
        const res = await fetch("/api/employees", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids }),
        });
        const data = (await res.json()) as {
          deletedIds?: string[];
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;

        if (!res.ok || !data.deletedIds) {
          notify("Delete failed", "error", data.error);
          return false;
        }

        const deletedSet = new Set(data.deletedIds);
        setState((prev) => ({
          ...prev,
          employees: prev.employees.filter((e) => !deletedSet.has(e.id)),
          attendanceEvents: prev.attendanceEvents.filter((ev) => !deletedSet.has(ev.employeeId)),
          attendanceRecords: prev.attendanceRecords.filter((r) => !deletedSet.has(r.employeeId)),
          leaveEntitlements: prev.leaveEntitlements.filter((le) => !deletedSet.has(le.employeeId)),
          leaveRequests: prev.leaveRequests.filter((l) => !deletedSet.has(l.employeeId)),
          payrollEntries: prev.payrollEntries.filter((p) => !deletedSet.has(p.employeeId)),
          onboardingDocs: prev.onboardingDocs.filter((d) => !deletedSet.has(d.employeeId)),
          inductionTasks: prev.inductionTasks.filter((t) => !deletedSet.has(t.employeeId)),
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify(
          `Deleted ${data.deletedIds.length} employee record(s)`,
          "success"
        );
        return true;
      } catch {
        notify("Network error", "error", "Delete request failed.");
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [notify]
  );

  const importEmployees = useCallback(
    async (rows: EmployeePayloadInput[]) => {
      setActionLoading(true);
      try {
        const res = await fetch("/api/employees/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rows, existingEmployees: state.employees }),
        });
        const data = (await res.json()) as {
          imported?: Employee[];
          onboardingDocs?: OnboardingDocument[];
          inductionTasks?: InductionTask[];
          leaveEntitlements?: LeaveEntitlement[];
          rowErrors?: Array<{ rowNumber: number; errors: Record<string, string> }>;
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;

        if (!res.ok || !data.imported) {
          notify("Import failed", "error", data.error);
          return {
            ok: false,
            importedCount: 0,
            skippedCount: rows.length,
            error: data.error,
          };
        }

        setDbEmpty(false);
        setState((prev) => ({
          ...prev,
          employees: [...prev.employees, ...data.imported!],
          onboardingDocs: [...prev.onboardingDocs, ...(data.onboardingDocs ?? [])],
          inductionTasks: [...prev.inductionTasks, ...(data.inductionTasks ?? [])],
          leaveEntitlements: [...prev.leaveEntitlements, ...(data.leaveEntitlements ?? [])],
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));

        const skippedCount = data.rowErrors?.length ?? 0;
        notify(
          `Imported ${data.imported.length} employee(s)`,
          skippedCount > 0 ? "warning" : "success",
          skippedCount > 0 ? `${skippedCount} row(s) skipped due to validation errors.` : undefined
        );
        return {
          ok: true,
          importedCount: data.imported.length,
          skippedCount,
        };
      } catch {
        notify("Import error", "error", "Failed to process spreadsheet import.");
        return { ok: false, importedCount: 0, skippedCount: rows.length, error: "Network error" };
      } finally {
        setActionLoading(false);
      }
    },
    [notify, state.employees]
  );

  const recordAttendanceEvent = useCallback(
    async (params: {
      employee: Employee;
      date: string;
      type: "check_in" | "check_out";
      timeLocal: string;
      source: CheckSource;
    }) => {
      setActionLoading(true);
      const idempotencyKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${params.employee.id}-${params.date}-${params.type}-${Date.now()}`;
      try {
        const existingRecord = state.attendanceRecords.find(
          (r) => r.employeeId === params.employee.id && r.date === params.date
        );
        const res = await fetch("/api/attendance", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          body: JSON.stringify({
            action: "check_event",
            employee: {
              id: params.employee.id,
              name: params.employee.name,
              departmentId: params.employee.departmentId,
            },
            date: params.date,
            type: params.type,
            timeLocal: params.timeLocal,
            source: params.source,
            existingEvents: state.attendanceEvents,
            existingRecord,
            policy: state.workingDayPolicy,
            holidays: state.publicHolidays,
          }),
        });
        const data = (await res.json()) as {
          event?: AttendanceEvent;
          record?: AttendanceRecord;
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;

        if (!res.ok || !data.event || !data.record) {
          notify("Attendance Event Rejected", "error", data.error);
          return false;
        }

        setState((prev) => {
          const idx = prev.attendanceRecords.findIndex(
            (r) => r.employeeId === data.record!.employeeId && r.date === data.record!.date
          );
          const nextRecords = [...prev.attendanceRecords];
          if (idx >= 0) nextRecords[idx] = data.record!;
          else nextRecords.push(data.record!);

          return {
            ...prev,
            attendanceEvents: [data.event!, ...prev.attendanceEvents],
            attendanceRecords: nextRecords,
            auditLogs: data.auditEntry
              ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
              : prev.auditLogs,
          };
        });
        notify(
          `${params.type === "check_in" ? "Check-In" : "Check-Out"} recorded`,
          data.record.isLate ? "warning" : "success",
          data.record.isLate
            ? `${params.employee.name} flagged Late (${data.record.minutesLate}m past shift start).`
            : `${params.employee.name} logged at ${params.timeLocal}.`
        );
        return true;
      } catch {
        notify("Network error", "error", "Could not log attendance event.");
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [notify, state.attendanceEvents, state.attendanceRecords, state.publicHolidays, state.workingDayPolicy]
  );

  const markAttendanceCells = useCallback(
    async (
      updates: Array<{
        employee: Employee;
        date: string;
        status: AttendanceStatus;
        note?: string;
        confirmWeekendOverride?: boolean;
      }>
    ) => {
      setActionLoading(true);
      const idempotencyKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `mark-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      try {
        const res = await fetch("/api/attendance", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": idempotencyKey,
          },
          body: JSON.stringify({
            action: "manual_mark",
            updates: updates.map((u) => ({
              employee: {
                id: u.employee.id,
                name: u.employee.name,
                departmentId: u.employee.departmentId,
              },
              date: u.date,
              status: u.status,
              note: u.note,
              confirmWeekendOverride: u.confirmWeekendOverride,
            })),
            existingRecords: state.attendanceRecords,
            policy: state.workingDayPolicy,
            holidays: state.publicHolidays,
          }),
        });
        const data = (await res.json()) as {
          records?: AttendanceRecord[];
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;

        if (!res.ok || !data.records) {
          notify("Attendance update blocked", "error", data.error);
          return false;
        }

        setState((prev) => {
          const nextRecords = [...prev.attendanceRecords];
          for (const rec of data.records!) {
            const idx = nextRecords.findIndex(
              (r) => r.employeeId === rec.employeeId && r.date === rec.date
            );
            if (idx >= 0) nextRecords[idx] = rec;
            else nextRecords.push(rec);
          }
          return {
            ...prev,
            attendanceRecords: nextRecords,
            auditLogs: data.auditEntry
              ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
              : prev.auditLogs,
          };
        });
        notify("Attendance updated", "success", `Saved ${data.records.length} record(s).`);
        return true;
      } catch {
        notify("Network error", "error", "Failed to save attendance.");
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [notify, state.attendanceRecords, state.publicHolidays, state.workingDayPolicy]
  );

  const updateWorkingPolicy = useCallback(
    async (policy: WorkingDayPolicy) => {
      setActionLoading(true);
      try {
        const res = await fetch("/api/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "working_policy", policy }),
        });
        const data = (await res.json()) as {
          policy?: WorkingDayPolicy;
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;
        if (!res.ok || !data.policy) {
          notify("Policy update rejected", "error", data.error);
          return false;
        }
        setState((prev) => ({
          ...prev,
          workingDayPolicy: data.policy!,
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify("Working day policy updated", "success");
        return true;
      } catch {
        notify("Network error", "error");
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [notify]
  );

  const updateHolidays = useCallback(
    async (holidays: PublicHoliday[]) => {
      setActionLoading(true);
      try {
        const res = await fetch("/api/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "holidays", holidays }),
        });
        const data = (await res.json()) as {
          holidays?: PublicHoliday[];
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;
        if (!res.ok || !data.holidays) {
          notify("Holiday update rejected", "error", data.error);
          return false;
        }
        setState((prev) => ({
          ...prev,
          publicHolidays: data.holidays!,
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify("Public holidays updated", "success");
        return true;
      } catch {
        notify("Network error", "error");
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [notify]
  );

  const applyLeave = useCallback(
    async (params: {
      employee: Employee;
      leaveType: LeaveType;
      startDate: string;
      endDate: string;
      isHalfDay: boolean;
      reason: string;
      submitAs: "Draft" | "Pending";
    }) => {
      setActionLoading(true);
      try {
        const res = await fetch("/api/leave", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            employee: {
              id: params.employee.id,
              name: params.employee.name,
              departmentId: params.employee.departmentId,
            },
            leaveType: params.leaveType,
            startDate: params.startDate,
            endDate: params.endDate,
            isHalfDay: params.isHalfDay,
            reason: params.reason,
            submitAs: params.submitAs,
            entitlements: state.leaveEntitlements,
            existingRequests: state.leaveRequests,
            policy: state.workingDayPolicy,
            holidays: state.publicHolidays,
          }),
        });
        const data = (await res.json()) as {
          leaveRequest?: LeaveRequest;
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;
        if (!res.ok || !data.leaveRequest) {
          notify("Leave request rejected", "error", data.error);
          return { ok: false, error: data.error, fieldErrors: data.fieldErrors };
        }
        setState((prev) => ({
          ...prev,
          leaveRequests: [data.leaveRequest!, ...prev.leaveRequests],
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify(
          `Leave ${data.leaveRequest.status}`,
          "success",
          `${data.leaveRequest.leaveType} (${data.leaveRequest.durationDays}d) saved.`
        );
        return { ok: true };
      } catch {
        notify("Network error", "error");
        return { ok: false, error: "Network error" };
      } finally {
        setActionLoading(false);
      }
    },
    [notify, state.leaveEntitlements, state.leaveRequests, state.publicHolidays, state.workingDayPolicy]
  );

  const transitionLeave = useCallback(
    async (params: {
      leaveId: string;
      targetStatus: LeaveStatus;
      reviewerComment?: string;
    }) => {
      const targetReq = state.leaveRequests.find((r) => r.id === params.leaveId);
      const emp = state.employees.find((e) => e.id === targetReq?.employeeId);
      if (!targetReq || !emp) return false;

      setActionLoading(true);
      try {
        const res = await fetch("/api/leave", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            leaveId: params.leaveId,
            targetStatus: params.targetStatus,
            reviewerComment: params.reviewerComment,
            employee: { id: emp.id, name: emp.name, departmentId: emp.departmentId },
            existingRequests: state.leaveRequests,
            entitlements: state.leaveEntitlements,
            attendanceRecords: state.attendanceRecords,
            policy: state.workingDayPolicy,
            holidays: state.publicHolidays,
          }),
        });
        const data = (await res.json()) as {
          leaveRequest?: LeaveRequest;
          attendanceRecords?: AttendanceRecord[];
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;

        if (!res.ok || !data.leaveRequest) {
          notify("Action not allowed", "error", data.error);
          return false;
        }

        setState((prev) => ({
          ...prev,
          leaveRequests: prev.leaveRequests.map((r) =>
            r.id === data.leaveRequest!.id ? data.leaveRequest! : r
          ),
          attendanceRecords: data.attendanceRecords ?? prev.attendanceRecords,
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify(
          `Leave marked ${params.targetStatus}`,
          params.targetStatus === "Rejected" ? "warning" : "success",
          params.targetStatus === "Approved"
            ? "Balance deducted & Attendance Register updated automatically."
            : targetReq.status === "Approved" && params.targetStatus === "Cancelled"
              ? "Approved balance restored & Attendance Register reverted."
              : undefined
        );
        return true;
      } catch {
        notify("Network error", "error");
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [
      notify,
      state.attendanceRecords,
      state.employees,
      state.leaveEntitlements,
      state.leaveRequests,
      state.publicHolidays,
      state.workingDayPolicy,
    ]
  );

  const calculatePayroll = useCallback(
    async (month: string, lopOverrides?: Record<string, number>) => {
      setActionLoading(true);
      try {
        const res = await fetch("/api/payroll", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "calculate",
            month,
            employees: state.employees,
            attendanceRecords: state.attendanceRecords,
            existingEntries: state.payrollEntries,
            config: state.payrollConfig,
            lopOverrides,
          }),
        });
        const data = (await res.json()) as {
          entries?: PayrollEntry[];
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;
        if (!res.ok || !data.entries) {
          notify("Payroll calculation blocked", "error", data.error);
          return false;
        }
        setState((prev) => ({
          ...prev,
          payrollEntries: [
            ...prev.payrollEntries.filter((e) => e.month !== month),
            ...data.entries!,
          ],
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify("Demo Payroll calculated", "success", `Updated ${data.entries.length} payslips for ${month}.`);
        return true;
      } catch {
        notify("Network error", "error");
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [notify, state.attendanceRecords, state.employees, state.payrollConfig, state.payrollEntries]
  );

  const finalizePayroll = useCallback(
    async (month: string) => {
      setActionLoading(true);
      try {
        const res = await fetch("/api/payroll", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "finalize",
            month,
            existingEntries: state.payrollEntries,
          }),
        });
        const data = (await res.json()) as {
          entries?: PayrollEntry[];
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;
        if (!res.ok || !data.entries) {
          notify("Finalization blocked", "error", data.error);
          return false;
        }
        setState((prev) => ({
          ...prev,
          payrollEntries: [
            ...prev.payrollEntries.filter((e) => e.month !== month),
            ...data.entries!,
          ],
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify("Demo Payroll Finalized & Locked", "success", `Payslips for ${month} are now locked.`);
        return true;
      } catch {
        notify("Network error", "error");
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [notify, state.payrollEntries]
  );

  const unlockPayroll = useCallback(
    async (month: string) => {
      setActionLoading(true);
      try {
        const res = await fetch("/api/payroll", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "unlock",
            month,
            existingEntries: state.payrollEntries,
          }),
        });
        const data = (await res.json()) as {
          entries?: PayrollEntry[];
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;
        if (!res.ok || !data.entries) {
          notify("Unlock failed", "error", data.error);
          return false;
        }
        setState((prev) => ({
          ...prev,
          payrollEntries: [
            ...prev.payrollEntries.filter((e) => e.month !== month),
            ...data.entries!,
          ],
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify("Payroll unlocked to Draft", "warning");
        return true;
      } catch {
        notify("Network error", "error");
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [notify, state.payrollEntries]
  );

  const updatePayrollConfig = useCallback(
    async (config: PayrollConfig) => {
      setActionLoading(true);
      try {
        const res = await fetch("/api/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "payroll_config", config }),
        });
        const data = (await res.json()) as {
          config?: PayrollConfig;
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;
        if (!res.ok || !data.config) {
          const detail = data.fieldErrors
            ? Object.values(data.fieldErrors)[0]
            : data.error;
          notify("Invalid payroll rate settings", "error", detail);
          return false;
        }
        setState((prev) => ({
          ...prev,
          payrollConfig: data.config!,
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify("Demo Payroll rates updated", "success", "Recalculate Draft payroll to apply.");
        return true;
      } catch {
        notify("Network error", "error");
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [notify]
  );

  const updateOnboardingDoc = useCallback(
    async (params: {
      docId: string;
      employee: Employee;
      status: OnboardingDocument["status"];
      fileName?: string;
    }) => {
      setActionLoading(true);
      try {
        const res = await fetch("/api/onboarding", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "document",
            docId: params.docId,
            status: params.status,
            fileName: params.fileName,
            employee: {
              id: params.employee.id,
              name: params.employee.name,
              departmentId: params.employee.departmentId,
            },
          }),
        });
        const data = (await res.json()) as {
          docId?: string;
          status?: OnboardingDocument["status"];
          fileName?: string;
          updatedAt?: string;
          modifiedBy?: string;
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;

        if (!res.ok || !data.docId) {
          notify("Onboarding update denied", "error", data.error);
          return false;
        }

        setState((prev) => ({
          ...prev,
          onboardingDocs: prev.onboardingDocs.map((d) =>
            d.id === data.docId
              ? {
                  ...d,
                  status: data.status!,
                  fileName:
                    data.status === "Pending" ? undefined : (data.fileName ?? d.fileName),
                  updatedAt: data.updatedAt ?? d.updatedAt,
                  modifiedBy: data.modifiedBy ?? d.modifiedBy,
                }
              : d
          ),
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify("Checklist item updated", "success");
        return true;
      } catch {
        notify("Network error", "error");
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [notify]
  );

  const toggleInductionTask = useCallback(
    async (params: { task: InductionTask; employee: Employee }) => {
      setActionLoading(true);
      try {
        const res = await fetch("/api/onboarding", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "induction",
            taskId: params.task.id,
            completed: !params.task.completed,
            taskTitle: params.task.taskTitle,
            employee: {
              id: params.employee.id,
              name: params.employee.name,
              departmentId: params.employee.departmentId,
            },
          }),
        });
        const data = (await res.json()) as {
          taskId?: string;
          completed?: boolean;
          completedAt?: string;
          modifiedBy?: string;
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;

        if (!res.ok || !data.taskId) {
          notify("Induction update denied", "error", data.error);
          return false;
        }

        setState((prev) => ({
          ...prev,
          inductionTasks: prev.inductionTasks.map((t) =>
            t.id === data.taskId
              ? {
                  ...t,
                  completed: Boolean(data.completed),
                  completedAt: data.completedAt,
                  modifiedBy: data.modifiedBy ?? t.modifiedBy,
                }
              : t
          ),
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify(
          data.completed ? "Induction task completed" : "Induction task reopened",
          "success"
        );
        return true;
      } catch {
        notify("Network error", "error");
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [notify]
  );

  const updateEvaluation = useCallback(
    async (params: {
      id: string;
      response?: string;
      reviewerScore?: number;
      reviewerNotes?: string;
      maxScore: number;
    }) => {
      setActionLoading(true);
      try {
        const res = await fetch("/api/evaluation", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
        const data = (await res.json()) as {
          id?: string;
          response?: string;
          reviewerScore?: number;
          reviewerNotes?: string;
          updatedAt?: string;
          modifiedBy?: string;
          auditEntry?: AuditLogEntry;
        } & ApiErrorPayload;

        if (!res.ok || !data.id) {
          notify("Save blocked", "error", data.error);
          return false;
        }

        setState((prev) => ({
          ...prev,
          evaluations: prev.evaluations.map((item) =>
            item.id === data.id
              ? {
                  ...item,
                  response: data.response ?? item.response,
                  reviewerScore: data.reviewerScore ?? item.reviewerScore,
                  reviewerNotes: data.reviewerNotes ?? item.reviewerNotes,
                  updatedAt: data.updatedAt ?? item.updatedAt,
                  modifiedBy: data.modifiedBy ?? item.modifiedBy,
                }
              : item
          ),
          auditLogs: data.auditEntry
            ? [data.auditEntry, ...prev.auditLogs].slice(0, 150)
            : prev.auditLogs,
        }));
        notify("Assessment response saved", "success");
        return true;
      } catch {
        notify("Network error", "error");
        return false;
      } finally {
        setActionLoading(false);
      }
    },
    [notify]
  );

  const visibleEmployees = useMemo(() => {
    if (!sessionUser) return [];
    const masked = state.employees.map((emp) =>
      maskEmployeeForRole(emp, sessionUser.role, sessionUser.employeeId)
    );
    if (sessionUser.role === "MANAGER") {
      return masked.filter((e) => e.departmentId === sessionUser.departmentId);
    }
    if (sessionUser.role === "EMPLOYEE") {
      return masked.filter((e) => e.id === sessionUser.employeeId);
    }
    return masked;
  }, [sessionUser, state.employees]);

  const value: HrmsContextValue = {
    sessionUser,
    authLoading,
    actionLoading,
    activeTab,
    setActiveTab,
    darkMode,
    toggleDarkMode,
    storageMode,
    dbEmpty,
    dbError,
    migrationModalOpen,
    setMigrationModalOpen,
    readBrowserBackupSnapshot,
    migrateToSupabase,
    state,
    visibleEmployees,
    notify,
    confirm,
    login,
    logout,
    resetDemoWorkspace,
    markAllNotificationsRead,
    sendMockWelcomeEmails,
    addEmployee,
    updateEmployee,
    deleteEmployees,
    importEmployees,
    recordAttendanceEvent,
    markAttendanceCells,
    updateWorkingPolicy,
    updateHolidays,
    applyLeave,
    transitionLeave,
    calculatePayroll,
    finalizePayroll,
    unlockPayroll,
    updatePayrollConfig,
    updateOnboardingDoc,
    toggleInductionTask,
    updateEvaluation,
  };

  return (
    <HrmsContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <ConfirmDialog
        open={confirmState.open}
        loading={actionLoading}
        onConfirm={() => resolveConfirm(true)}
        onCancel={() => resolveConfirm(false)}
        {...confirmState.options}
      />
      <ClickHighlightLayer />
    </HrmsContext.Provider>
  );
}
