"use client";

import React, { useEffect, useState } from "react";
import {
  Award,
  Bell,
  CalendarCheck,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Database,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sun,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { DatabaseMigrationModal } from "@/components/DatabaseMigrationModal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { type NavTab, useHrms } from "@/context/HrmsContext";

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "employees", label: "Employees", icon: Users },
  { id: "attendance", label: "Attendance", icon: CalendarCheck },
  { id: "leave", label: "Leave", icon: CalendarClock },
  { id: "payroll", label: "Payroll", icon: Wallet },
  { id: "onboarding", label: "Onboarding", icon: UserPlus },
  { id: "reports", label: "HR Reports", icon: FileSpreadsheet },
  { id: "evaluation", label: "Evaluation", icon: Award },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    sessionUser,
    activeTab,
    setActiveTab,
    darkMode,
    toggleDarkMode,
    storageMode,
    dbEmpty,
    dbError,
    setMigrationModalOpen,
    state,
    markAllNotificationsRead,
    logout,
    resetDemoWorkspace,
    confirm,
  } = useHrms();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    if (!notifOpen && !profileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [notifOpen, profileOpen]);

  const visibleNotifications = React.useMemo(() => {
    if (sessionUser?.role === "HR_ADMIN") return state.notifications;
    const firstName =
      sessionUser?.name.replace(/\(DEMO\)/gi, "").trim().toLowerCase() ?? "";
    return state.notifications.filter((n) => {
      const text = `${n.title} ${n.message}`.toLowerCase();
      if (firstName && text.includes(firstName)) return true;
      return !text.includes("payroll") && !text.includes("onboarding") && !text.includes("await review");
    });
  }, [sessionUser?.name, sessionUser?.role, state.notifications]);

  const unreadCount = visibleNotifications.filter((n) => !n.read).length;

  const handleLogout = async (clearCache: boolean) => {
    setProfileOpen(false);
    await logout(clearCache);
  };

  const handleReset = async () => {
    setProfileOpen(false);
    const ok = await confirm({
      title: "Reset Demo Workspace?",
      message:
        "This restores all 10 seeded demo employees, attendance registers, leave requests, and payroll drafts to their initial state.",
      confirmLabel: "Reset Demo Data",
      tone: "warning",
    });
    if (ok) resetDemoWorkspace();
  };

  const initials =
    sessionUser?.name
      .replace(/\(DEMO\)/gi, "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join("")
      .toUpperCase() || "HR";

  return (
    <div className="bg-pattern-plus min-h-screen text-slate-900 dark:text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-teal-700 focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside
          aria-label="Primary Navigation"
          className={`no-print fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200/80 bg-white/95 backdrop-blur-md transition-all duration-200 lg:static dark:border-slate-800 dark:bg-slate-900/95 ${
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          } ${sidebarCollapsed ? "lg:w-20" : "w-64"}`}
        >
          <div className="flex h-16 items-center justify-between border-b border-slate-200/80 px-4 dark:border-slate-800">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div
                data-highlightable="true"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-gradient-to-br from-[#064e3b] via-[#0f766e] to-[#0d9488] text-white shadow-md shadow-teal-700/25"
              >
                <Users className="h-5 w-5" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold tracking-tight">
                    PulseHR<span className="text-teal-700 dark:text-teal-400">.demo</span>
                  </p>
                  <p className="truncate text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    DEMO SANDBOX
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:inline-flex dark:text-slate-400 dark:hover:bg-slate-800"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  aria-current={isActive ? "page" : undefined}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                    isActive
                      ? "bg-gradient-to-r from-[#064e3b] via-[#0f766e] to-[#0d9488] text-white shadow-md shadow-teal-700/25"
                      : "text-slate-600 hover:bg-teal-50/80 hover:text-teal-800 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white"
                  } ${sidebarCollapsed ? "lg:justify-center lg:px-2" : ""}`}
                >
                  <Icon className="h-4.5 w-4.5 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          {!sidebarCollapsed && (
            <div className="border-t border-slate-200 p-3 dark:border-slate-800">
              <div className="rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                <div className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Synthetic Demo Mode
                </div>
                <p className="mt-1 leading-relaxed">
                  No real PII or live payroll transfers. Statutory rates are configurable demo defaults.
                </p>
              </div>
            </div>
          )}
        </aside>

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Header */}
          <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-base font-semibold capitalize sm:text-lg">
                  {NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? "Dashboard"}
                </h1>
              </div>
              <StatusBadge label="DEMO" className="hidden sm:inline-flex" />
              <button
                type="button"
                onClick={() => sessionUser?.role === "HR_ADMIN" && setMigrationModalOpen(true)}
                className="hidden items-center gap-1 rounded-full sm:inline-flex"
                title={
                  sessionUser?.role === "HR_ADMIN"
                    ? "Inspect database status or migrate localStorage data"
                    : "Active storage backend"
                }
              >
                <StatusBadge
                  label={
                    storageMode === "supabase"
                      ? "Supabase Live"
                      : storageMode === "supabase_error"
                        ? "DB Error"
                        : "Local Demo"
                  }
                  tone={
                    storageMode === "supabase"
                      ? "green"
                      : storageMode === "supabase_error"
                        ? "red"
                        : "amber"
                  }
                />
              </button>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div className="hidden items-center gap-1.5 md:flex">
                <label htmlFor="quick-jump" className="sr-only">
                  Quick module jump
                </label>
                <select
                  id="quick-jump"
                  aria-label="Quick jump to module"
                  value={activeTab}
                  onChange={(e) => setActiveTab(e.target.value as NavTab)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {NAV_ITEMS.map((item) => (
                    <option key={item.id} value={item.id}>
                      Go to: {item.label}
                    </option>
                  ))}
                </select>
              </div>

              {sessionUser && (
                <StatusBadge
                  label={
                    sessionUser.role === "HR_ADMIN"
                      ? "HR Admin"
                      : sessionUser.role === "MANAGER"
                        ? "Manager"
                        : "Employee"
                  }
                />
              )}

              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {/* Notifications */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    setProfileOpen(false);
                  }}
                  aria-label="Open notifications"
                  className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <span className="text-xs font-semibold">HR Alerts</span>
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[11px] font-medium text-teal-700 hover:underline dark:text-teal-400"
                      >
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {visibleNotifications.length === 0 ? (
                        <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                          No alerts in your RBAC scope.
                        </p>
                      ) : (
                        visibleNotifications.map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-xl border p-2.5 text-xs ${
                            n.read
                              ? "border-slate-100 bg-slate-50/50 opacity-75 dark:border-slate-800 dark:bg-slate-800/30"
                              : "border-teal-200 bg-teal-50/60 dark:border-teal-900/50 dark:bg-teal-950/30"
                          }`}
                        >
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {n.title}
                          </p>
                          <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                            {n.message}
                          </p>
                        </div>
                      )))}
                    </div>
                  </div>
                )}
              </div>

              {/* Profile Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((o) => !o);
                    setNotifOpen(false);
                  }}
                  aria-label="Open user profile menu"
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1 pr-2.5 pl-1 text-left hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#064e3b] to-[#0d9488] text-xs font-bold text-white">
                    {initials}
                  </span>
                  <span className="hidden max-w-[130px] truncate text-xs font-medium sm:inline">
                    {sessionUser?.name}
                  </span>
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-800 dark:bg-slate-900">
                    <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                      <p className="text-xs font-semibold">{sessionUser?.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {sessionUser?.title}
                      </p>
                    </div>
                    <div className="mt-1 space-y-1">
                      <button
                        type="button"
                        onClick={() => handleLogout(false)}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Users className="h-3.5 w-3.5" />
                        Switch Demo Role (Keep Edits)
                      </button>
                      {sessionUser?.role === "HR_ADMIN" && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setProfileOpen(false);
                              setMigrationModalOpen(true);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950/40"
                          >
                            <Database className="h-3.5 w-3.5" />
                            Supabase DB &amp; Migration
                          </button>
                          <button
                            type="button"
                            onClick={handleReset}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Reset Demo Seed Data
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleLogout(true)}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out & Clear Cache
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Main View */}
          <main id="main-content" className="flex-1 p-4 sm:p-6">
            {storageMode === "supabase_error" && (
              <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-3 text-xs text-rose-950 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-100">
                <div>
                  <strong>Supabase PostgreSQL Connection Error:</strong>{" "}
                  {dbError ?? "Unable to query database tables. Verify .env.local and run migrations 001–003."}
                </div>
                {sessionUser?.role === "HR_ADMIN" && (
                  <button
                    type="button"
                    onClick={() => setMigrationModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 px-3.5 py-2 font-semibold text-white shadow-xs hover:bg-rose-800"
                  >
                    <Database className="h-3.5 w-3.5" />
                    Inspect DB Status
                  </button>
                )}
              </div>
            )}
            {sessionUser?.role === "HR_ADMIN" &&
              storageMode === "supabase" &&
              dbEmpty && (
                <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50/90 px-4 py-3 text-xs text-teal-950 dark:border-teal-900/60 dark:bg-teal-950/50 dark:text-teal-100">
                  <div>
                    <strong>Supabase PostgreSQL Connected — Empty Database:</strong>{" "}
                    Import your existing browser demo data or seed the 10 built-in employees without losing your local backup.
                  </div>
                  <button
                    type="button"
                    onClick={() => setMigrationModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#064e3b] to-[#0d9488] px-3.5 py-2 font-semibold text-white shadow-xs"
                  >
                    <Database className="h-3.5 w-3.5" />
                    Migrate / Seed Database
                  </button>
                </div>
              )}
            {children}
          </main>
          <DatabaseMigrationModal />

          <footer className="no-print border-t border-slate-200 bg-white px-6 py-3 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            PulseHR Candidate Assessment Environment · All profiles, masked IDs, and statutory
            PF/ESI/TDS rates are illustrative <strong>DEMO</strong> placeholders.
          </footer>
        </div>
      </div>
    </div>
  );
}
