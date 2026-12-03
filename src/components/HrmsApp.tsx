"use client";

import React from "react";
import { LoaderCircle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AttendanceView } from "@/components/AttendanceView";
import { DashboardView } from "@/components/DashboardView";
import { EmployeesView } from "@/components/EmployeesView";
import { EvaluationView } from "@/components/EvaluationView";
import { LeaveView } from "@/components/LeaveView";
import { LoginScreen } from "@/components/LoginScreen";
import { OnboardingView } from "@/components/OnboardingView";
import { PayrollView } from "@/components/PayrollView";
import { ReportsView } from "@/components/ReportsView";
import { useHrms } from "@/context/HrmsContext";

export function HrmsApp() {
  const { sessionUser, authLoading, activeTab } = useHrms();

  if (authLoading) {
    return (
      <div className="bg-pattern-plus flex min-h-screen flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-300">
        <LoaderCircle className="h-8 w-8 animate-spin text-teal-600" />
        <p className="text-sm font-medium">Loading PulseHR Demo Workspace...</p>
      </div>
    );
  }

  if (!sessionUser) {
    return <LoginScreen />;
  }

  return (
    <AppShell>
      {activeTab === "dashboard" && <DashboardView />}
      {activeTab === "employees" && <EmployeesView />}
      {activeTab === "attendance" && <AttendanceView />}
      {activeTab === "leave" && <LeaveView />}
      {activeTab === "payroll" && <PayrollView />}
      {activeTab === "onboarding" && <OnboardingView />}
      {activeTab === "reports" && <ReportsView />}
      {activeTab === "evaluation" && <EvaluationView />}
    </AppShell>
  );
}
