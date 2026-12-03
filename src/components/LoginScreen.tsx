"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  CalendarCheck,
  CircleAlert,
  CircleCheck,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { useHrms } from "@/context/HrmsContext";
import type { Role } from "@/types/hrms";

const ROLE_PRESETS: Array<{
  role: Role;
  shortLabel: string;
  label: string;
  email: string;
  passcode: string;
  summary: string;
}> = [
  {
    role: "HR_ADMIN",
    shortLabel: "HR Admin",
    label: "HR Admin (Full Access)",
    email: "jane.smith@example.com",
    passcode: "DEMO-HR-2026",
    summary: "Employee CRUD, CSV/XLSX import, policy config & payroll finalization.",
  },
  {
    role: "MANAGER",
    shortLabel: "Manager",
    label: "Engineering Manager",
    email: "john.doe@example.com",
    passcode: "DEMO-MGR-2026",
    summary: "Department roster, team attendance marking & subordinate leave approvals.",
  },
  {
    role: "EMPLOYEE",
    shortLabel: "Employee",
    label: "Employee (Self-Service)",
    email: "alice.johnson@example.com",
    passcode: "DEMO-EMP-2026",
    summary: "Personal check-in/out, leave requests, induction & own Demo Payslip.",
  },
];

export function LoginScreen() {
  const { login, actionLoading, darkMode, toggleDarkMode } = useHrms();

  const [identifier, setIdentifier] = useState(ROLE_PRESETS[0].email);
  const [passcode, setPasscode] = useState(ROLE_PRESETS[0].passcode);
  const [showPasscode, setShowPasscode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activePreset = ROLE_PRESETS.find(
    (p) => p.email.toLowerCase() === identifier.trim().toLowerCase()
  );

  const handleSelectPreset = (preset: (typeof ROLE_PRESETS)[number]) => {
    setIdentifier(preset.email);
    setPasscode(preset.passcode);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!identifier.trim() || !passcode.trim()) {
      setErrorMsg("Please enter a demo account email and passcode.");
      return;
    }
    const res = await login(identifier, passcode);
    if (!res.ok) {
      setErrorMsg(res.error ?? "Authentication failed.");
    }
  };

  return (
    <div className="bg-pattern-hex flex min-h-screen flex-col text-slate-900 dark:text-slate-100">
      {/* Top Deep Emerald-Teal Info Strip */}
      <div className="bg-[#064e3b] px-4 py-2 text-[11px] font-medium text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-bold text-slate-950">
              <ShieldCheck className="h-3 w-3" />
              100% DEMO SANDBOX
            </span>
            <span className="opacity-95">
              Enterprise HRMS Practical Assessment · Synthetic Data &amp; Configurable Statutory Rates
            </span>
          </div>
          <span className="hidden rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[10px] sm:inline-block">
            Zero Real PII · RBAC Enforced
          </span>
        </div>
      </div>

      {/* Top Glass Header */}
      <header className="border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              data-highlightable="true"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl bg-gradient-to-br from-[#064e3b] via-[#0f766e] to-[#0d9488] text-white shadow-md shadow-teal-700/25"
            >
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                PulseHR<span className="text-teal-700 dark:text-teal-400">.demo</span>
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Workforce Operations &amp; Candidate Assessment Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-teal-700" />
              )}
              <span className="hidden sm:inline">{darkMode ? "Light" : "Dark"}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Center Split-Screen Auth Hero */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-10">
        <div className="w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_24px_70px_-18px_rgba(6,78,59,0.26)] lg:grid lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
          {/* Left Deep Emerald-Teal Panel */}
          <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#053b2e] via-[#0b5c4d] to-[#0d9488] p-8 text-white lg:col-span-6 lg:p-10">
            <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-amber-400/15 blur-2xl" />

            <div className="relative z-10">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-slate-950 shadow-sm">
                <ShieldCheck className="h-3.5 w-3.5" />
                100% Verified RBAC Demo
              </span>

              <h2 className="mt-5 text-3xl font-extrabold tracking-tight leading-tight sm:text-4xl">
                Manage &amp; Assess{" "}
                <span className="text-amber-300">HR Workflows</span>{" "}
                Faster
              </h2>

              <p className="mt-3 text-sm leading-relaxed text-emerald-50/90">
                Explore complete People Operations—from Employee Master &amp; Event-Driven
                Attendance to Leave Approvals, Payroll Processing, and Exportable Reports.
              </p>

              <div className="mt-7 space-y-3">
                <div
                  data-highlightable="true"
                  className="flex cursor-pointer items-start gap-3.5 rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs transition hover:bg-white/15"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
                    <UserCheck className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Least-Privilege RBAC Security</p>
                    <p className="text-xs text-emerald-50/85">
                      Server-signed HttpOnly cookies isolate HR Admin, Manager &amp; Employee scopes.
                    </p>
                  </div>
                </div>

                <div
                  data-highlightable="true"
                  className="flex cursor-pointer items-start gap-3.5 rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs transition hover:bg-white/15"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
                    <CalendarCheck className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Automated Attendance &amp; Leave</p>
                    <p className="text-xs text-emerald-50/85">
                      Idempotent check-ins, holiday-excluded leave days &amp; half-day (0.5) math.
                    </p>
                  </div>
                </div>

                <div
                  data-highlightable="true"
                  className="flex cursor-pointer items-start gap-3.5 rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs transition hover:bg-white/15"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
                    <Wallet className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Transparent Demo Payroll</p>
                    <p className="text-xs text-emerald-50/85">
                      PF/ESI demo logic, 26-day LOP deductions, CSV/XLSX &amp; PDF Payslips.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 mt-8 flex items-center gap-2 border-t border-white/15 pt-4 text-xs text-emerald-50/90">
              <CircleCheck className="h-4 w-4 text-amber-300" />
              <span>Zero real PII · Aadhaar/PAN/Bank fields use masked demo placeholders</span>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="flex flex-col justify-center p-7 sm:p-10 lg:col-span-6">
            <div className="mx-auto w-full max-w-md">
              <div className="flex flex-col items-center text-center">
                <div
                  data-highlightable="true"
                  className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-2xl border border-amber-200 bg-amber-50 text-slate-900 shadow-xs dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200"
                >
                  <UserCheck className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-2xl font-bold tracking-tight">Welcome Back!</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Select a demo RBAC role or authenticate with synthetic credentials
                </p>
              </div>

              {/* 1-Click Role Persona Tabs */}
              <div className="mt-6">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Quick Role Preset
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {ROLE_PRESETS.map((preset) => {
                    const selected =
                      identifier.toLowerCase() === preset.email.toLowerCase();
                    return (
                      <button
                        key={preset.role}
                        type="button"
                        onClick={() => handleSelectPreset(preset)}
                        className={`rounded-xl border px-2.5 py-2 text-center transition ${
                          selected
                            ? "border-teal-600 bg-teal-50 text-teal-900 shadow-xs ring-2 ring-teal-500/25 dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-200"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
                        }`}
                      >
                        <span className="block text-xs font-bold">{preset.shortLabel}</span>
                        <span className="mt-0.5 block truncate text-[10px] opacity-75">
                          {preset.passcode}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                  {activePreset ? (
                    <>
                      <strong className="text-slate-800 dark:text-slate-100">
                        {activePreset.label}:
                      </strong>{" "}
                      {activePreset.summary}
                    </>
                  ) : (
                    <>
                      <strong className="text-slate-800 dark:text-slate-100">
                        Custom Employee Self-Service:
                      </strong>{" "}
                      Sign in with an active workspace employee&apos;s Email ID or Code and assigned{" "}
                      <code className="font-mono font-semibold">DEMO-*</code> passcode.
                    </>
                  )}
                </p>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Newly onboarded active employees can also sign in below using their Email ID and
                  assigned <code className="font-mono font-semibold">DEMO-&lt;EMP-CODE&gt;</code>{" "}
                  passcode.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="demo-email"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Email Address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                    <input
                      id="demo-email"
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-3 pl-10 text-sm text-slate-900 transition focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-3 focus:ring-teal-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                      placeholder="jane.smith@example.com"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="demo-passcode"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Demo Passcode
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                    <input
                      id="demo-passcode"
                      type={showPasscode ? "text" : "password"}
                      value={passcode}
                      onChange={(e) => setPasscode(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-10 pl-10 text-sm text-slate-900 transition focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-3 focus:ring-teal-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                      placeholder="Enter demo passcode"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasscode((s) => !s)}
                      aria-label={showPasscode ? "Hide demo passcode" : "Show demo passcode"}
                      className="absolute top-2.5 right-2.5 rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      {showPasscode ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-200"
                  >
                    <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={actionLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#064e3b] via-[#0f766e] to-[#0d9488] px-4 py-3 text-sm font-bold text-white shadow-lg shadow-teal-700/25 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-teal-700/35 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 disabled:opacity-60"
                >
                  <span>{actionLoading ? "Signing in..." : "Sign In to Demo Workspace"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>Session uses HttpOnly signed cookies &amp; clears cache on logout</span>
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
