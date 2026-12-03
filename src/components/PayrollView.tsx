"use client";

import React, { useMemo, useState } from "react";
import {
  Calculator,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Printer,
  ShieldAlert,
  SlidersHorizontal,
  LockOpen,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useHrms } from "@/context/HrmsContext";
import { downloadCsvFile, downloadXlsxFile } from "@/lib/export";
import { formatCurrencyINR, formatIsoMonthLabel } from "@/lib/hrms-engine";
import { DEMO_ACTIVE_MONTH } from "@/lib/seed-data";
import type { PayrollConfig, PayrollEntry } from "@/types/hrms";

export function PayrollView() {
  const {
    sessionUser,
    state,
    visibleEmployees,
    calculatePayroll,
    finalizePayroll,
    unlockPayroll,
    updatePayrollConfig,
    confirm,
    notify,
    actionLoading,
  } = useHrms();

  const isAdmin = sessionUser?.role === "HR_ADMIN";
  const isManager = sessionUser?.role === "MANAGER";

  const [selectedMonth, setSelectedMonth] = useState(DEMO_ACTIVE_MONTH);
  const [lopOverrides, setLopOverrides] = useState<Record<string, number>>({});
  const [ratesOpen, setRatesOpen] = useState(false);
  const [showFormulaGuide, setShowFormulaGuide] = useState(false);
  const [draftConfig, setDraftConfig] = useState<PayrollConfig>(state.payrollConfig);
  const [payslipEntry, setPayslipEntry] = useState<PayrollEntry | null>(null);

  const empMap = useMemo(
    () => new Map(state.employees.map((e) => [e.id, e])),
    [state.employees]
  );
  const deptMap = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d.name])),
    [state.departments]
  );

  const scopedEntries = useMemo(() => {
    const visibleIds = new Set(visibleEmployees.map((e) => e.id));
    return state.payrollEntries.filter(
      (p) => p.month === selectedMonth && visibleIds.has(p.employeeId)
    );
  }, [selectedMonth, state.payrollEntries, visibleEmployees]);

  const isMonthFinalized =
    scopedEntries.length > 0 && scopedEntries.every((e) => e.status === "Finalized");

  const totals = useMemo(() => {
    return scopedEntries.reduce(
      (acc, p) => ({
        gross: acc.gross + p.grossSalary,
        pfEe: acc.pfEe + p.pfEmployee,
        pfEr: acc.pfEr + p.pfEmployer,
        esiEe: acc.esiEe + p.esiEmployee,
        esiEr: acc.esiEr + p.esiEmployer,
        lop: acc.lop + p.lopDeduction,
        deductions: acc.deductions + p.totalDeductions,
        net: acc.net + p.netSalary,
      }),
      { gross: 0, pfEe: 0, pfEr: 0, esiEe: 0, esiEr: 0, lop: 0, deductions: 0, net: 0 }
    );
  }, [scopedEntries]);

  const monthOverridesPayload = useMemo(() => {
    const prefix = `${selectedMonth}:`;
    const result: Record<string, number> = {};
    for (const [k, val] of Object.entries(lopOverrides)) {
      if (k.startsWith(prefix) && Number.isFinite(val)) {
        result[k.slice(prefix.length)] = val;
      }
    }
    return result;
  }, [lopOverrides, selectedMonth]);

  if (isManager) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
        <div className="flex items-center gap-2 font-semibold">
          <ShieldAlert className="h-5 w-5" />
          RBAC Least Privilege: Payroll Restricted
        </div>
        <p className="mt-2 text-xs leading-relaxed">
          As a <strong>Department Manager</strong>, salary structures and payroll processing are
          restricted to <strong>HR Admin</strong>. Switch to HR Admin to calculate/finalize
          payroll, or Employee to view a self-service Demo Payslip.
        </p>
      </div>
    );
  }

  const handleFinalize = async () => {
    const ok = await confirm({
      title: `Finalize & Lock ${formatIsoMonthLabel(selectedMonth)} Demo Payroll?`,
      message:
        "Finalizing locks all payslips for this month against edits. Only HR Admin can unlock them afterward.",
      confirmLabel: "Finalize Payroll",
      tone: "warning",
    });
    if (ok) await finalizePayroll(selectedMonth);
  };

  const clearMonthOverrides = (month: string) => {
    const prefix = `${month}:`;
    setLopOverrides((prev) => {
      const next: Record<string, number> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!k.startsWith(prefix)) next[k] = v;
      }
      return next;
    });
  };

  const handleUnlock = async () => {
    const ok = await confirm({
      title: `Unlock ${formatIsoMonthLabel(selectedMonth)} Payroll?`,
      message:
        "Unlocking returns finalized payslips to Draft mode so LOP days or statutory demo rates can be recalculated.",
      confirmLabel: "Unlock to Draft",
      tone: "warning",
    });
    if (ok) {
      const unlocked = await unlockPayroll(selectedMonth);
      if (unlocked) clearMonthOverrides(selectedMonth);
    }
  };

  const handleExport = (format: "csv" | "xlsx") => {
    const headers = [
      "Emp ID",
      "Employee",
      "Month",
      "Basic (Demo)",
      "HRA (Demo)",
      "Allowances (Demo)",
      "Gross Salary (Demo)",
      "PF EE (12% Demo)",
      "PF ER (12% Demo)",
      "ESI EE (0.75% Demo)",
      "ESI ER (3.25% Demo)",
      "PT (Demo)",
      "TDS (Demo)",
      "LOP Days",
      "LOP Deduction",
      "Total Deductions",
      "Net Salary (Demo)",
      "Status",
    ];
    const rows = scopedEntries.map((p) => {
      const emp = empMap.get(p.employeeId);
      return [
        emp?.employeeCode ?? p.employeeId,
        emp?.name ?? p.employeeId,
        p.month,
        p.basic,
        p.hra,
        p.otherAllowances,
        p.grossSalary,
        p.pfEmployee,
        p.pfEmployer,
        p.esiEmployee,
        p.esiEmployer,
        p.professionalTax,
        p.tdsDemo,
        p.lopDays,
        p.lopDeduction,
        p.totalDeductions,
        p.netSalary,
        p.status,
      ];
    });
    if (format === "csv") {
      downloadCsvFile(`demo-payroll-${selectedMonth}.csv`, headers, rows);
    } else {
      downloadXlsxFile(
        `demo-payroll-${selectedMonth}.xlsx`,
        `Payroll-${selectedMonth}`,
        headers,
        rows
      );
    }
    notify(`Exported ${scopedEntries.length} payroll row(s) to ${format.toUpperCase()}`, "success");
  };

  const saveRates = async () => {
    const ok = await updatePayrollConfig(draftConfig);
    if (ok) setRatesOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Demo Watermark Banner */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
        <div>
          <strong>DEMO PAYROLL ENGINE — ILLUSTRATIVE RATES ONLY:</strong> PF{" "}
          {(state.payrollConfig.pfEmployeeRate * 100).toFixed(1)}% EE /{" "}
          {(state.payrollConfig.pfEmployerRate * 100).toFixed(1)}% ER · ESI{" "}
          {(state.payrollConfig.esiEmployeeRate * 100).toFixed(2)}% EE /{" "}
          {(state.payrollConfig.esiEmployerRate * 100).toFixed(2)}% ER (Gross ≤{" "}
          {formatCurrencyINR(state.payrollConfig.esiGrossCeiling)}) · LOP Divisor:{" "}
          {state.payrollConfig.lopDivisor} days.
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFormulaGuide((v) => !v)}
            className="rounded-lg border border-amber-300 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-white dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-900/60"
          >
            {showFormulaGuide ? "Hide Formulas" : "Show Formulas"}
          </button>
          <StatusBadge label="Demo Rate" tone="amber" />
        </div>
      </div>

      {showFormulaGuide && (
        <div className="no-print rounded-2xl border border-teal-200 bg-teal-50/70 p-4 text-xs text-slate-700 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-slate-200">
          <p className="font-semibold text-teal-900 dark:text-teal-200">
            Payroll Calculation Formulas (Demo India Statutory Logic)
          </p>
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
            <li>
              <strong>Gross Salary:</strong> Basic + HRA + Other Allowances
            </li>
            <li>
              <strong>PF (Demo):</strong> Employee {(state.payrollConfig.pfEmployeeRate * 100).toFixed(1)}% of Basic · Employer {(state.payrollConfig.pfEmployerRate * 100).toFixed(1)}% of Basic
            </li>
            <li>
              <strong>ESI (Demo):</strong> {(state.payrollConfig.esiEmployeeRate * 100).toFixed(2)}% EE + {(state.payrollConfig.esiEmployerRate * 100).toFixed(2)}% ER only if Gross ≤ {formatCurrencyINR(state.payrollConfig.esiGrossCeiling)}
            </li>
            <li>
              <strong>LOP Deduction:</strong> (Gross ÷ {state.payrollConfig.lopDivisor}) × Unapproved Absence Days
            </li>
            <li className="sm:col-span-2">
              <strong>Example (₹30,000 Gross, 1 LOP day):</strong> LOP ≈ ₹1,154 (30,000 ÷ 26) · ESI ₹0 (Gross &gt; ₹21,000) · Net = Gross − (PF + PT + TDS + LOP)
            </li>
          </ul>
        </div>
      )}

      {/* Controls */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="pay-month" className="block text-[11px] font-medium text-slate-500">
              Payroll Period
            </label>
            <input
              id="pay-month"
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="mt-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          {scopedEntries.length > 0 && (
            <StatusBadge label={isMonthFinalized ? "Finalized" : "Draft"} />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExport("csv")}
            disabled={scopedEntries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport("xlsx")}
            disabled={scopedEntries.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Summary
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => {
                  setDraftConfig(state.payrollConfig);
                  setRatesOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Demo Rates
              </button>
              <button
                type="button"
                disabled={actionLoading || isMonthFinalized}
                onClick={async () => {
                  const ok = await calculatePayroll(selectedMonth, monthOverridesPayload);
                  if (ok) clearMonthOverrides(selectedMonth);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#064e3b] via-[#0f766e] to-[#0d9488] px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-teal-700/20 transition hover:-translate-y-0.5 disabled:opacity-40"
              >
                <Calculator className="h-3.5 w-3.5" />
                Calculate Draft
              </button>
              {isMonthFinalized ? (
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={handleUnlock}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                >
                  <LockOpen className="h-3.5 w-3.5" />
                  Unlock
                </button>
              ) : (
                <button
                  type="button"
                  disabled={actionLoading || scopedEntries.length === 0}
                  onClick={handleFinalize}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Finalize Payroll
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500">Gross Payroll (Demo)</p>
          <p className="mt-2 text-xl font-bold tabular-nums">
            {formatCurrencyINR(totals.gross)}
          </p>
        </div>
        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500">PF Total (EE + ER Demo)</p>
          <p className="mt-2 text-xl font-bold tabular-nums">
            {formatCurrencyINR(totals.pfEe + totals.pfEr)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            EE {formatCurrencyINR(totals.pfEe)} · ER {formatCurrencyINR(totals.pfEr)}
          </p>
        </div>
        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500">ESI Total (EE + ER Demo)</p>
          <p className="mt-2 text-xl font-bold tabular-nums">
            {formatCurrencyINR(totals.esiEe + totals.esiEr)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            EE {formatCurrencyINR(totals.esiEe)} · ER {formatCurrencyINR(totals.esiEr)}
          </p>
        </div>
        <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500">Net Disbursement (Demo)</p>
          <p className="mt-2 text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatCurrencyINR(totals.net)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            LOP Deducted: {formatCurrencyINR(totals.lop)}
          </p>
        </div>
      </div>

      {/* Payroll Sheet Table */}
      <div
        id={!payslipEntry ? "hrms-print-area" : undefined}
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-semibold">
            Payroll Sheet — {formatIsoMonthLabel(selectedMonth)} ({scopedEntries.length} Payslips)
          </h2>
          <p className="text-[11px] text-slate-500">
            Gross = Basic + HRA + Allowances · Net = Gross − (PF + ESI + PT + TDS + LOP). Click
            Payslip to preview & print PDF.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3 font-semibold">Employee</th>
                <th className="px-3 py-3 text-right font-semibold">Basic</th>
                <th className="px-3 py-3 text-right font-semibold">HRA + Allow</th>
                <th className="px-3 py-3 text-right font-semibold">Gross</th>
                <th className="px-3 py-3 text-right font-semibold">
                  PF ({(state.payrollConfig.pfEmployeeRate * 100).toFixed(1)}%)
                </th>
                <th className="px-3 py-3 text-right font-semibold">
                  ESI ({(state.payrollConfig.esiEmployeeRate * 100).toFixed(2)}%)
                </th>
                <th className="px-3 py-3 text-right font-semibold">PT/TDS</th>
                <th className="px-3 py-3 text-right font-semibold">LOP Days</th>
                <th className="px-3 py-3 text-right font-semibold">LOP Ded</th>
                <th className="px-3 py-3 text-right font-semibold">Net Pay</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="no-print px-4 py-3 text-right font-semibold">Payslip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {scopedEntries.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-6 py-10 text-center text-slate-500">
                    No payroll calculated for {selectedMonth}.{" "}
                    {isAdmin && 'Click "Calculate Draft" above to generate demo payroll.'}
                  </td>
                </tr>
              ) : (
                scopedEntries.map((entry) => {
                  const emp = empMap.get(entry.employeeId);
                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/20"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {emp?.name ?? entry.employeeId}
                        </p>
                        <p className="text-[10px] text-slate-400">{emp?.employeeCode}</p>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {formatCurrencyINR(entry.basic)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {formatCurrencyINR(entry.hra + entry.otherAllowances)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-semibold">
                        {formatCurrencyINR(entry.grossSalary)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {formatCurrencyINR(entry.pfEmployee)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {entry.esiEmployee > 0 ? (
                          formatCurrencyINR(entry.esiEmployee)
                        ) : (
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            Exempt (&gt;{formatCurrencyINR(state.payrollConfig.esiGrossCeiling)})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {formatCurrencyINR(entry.professionalTax + entry.tdsDemo)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {isAdmin && entry.status === "Draft" ? (
                          <input
                            type="number"
                            min={0}
                            max={31}
                            step={0.5}
                            aria-label={`LOP days for ${emp?.name}`}
                            value={
                              lopOverrides[`${selectedMonth}:${entry.employeeId}`] ??
                              entry.lopDays
                            }
                            onChange={(e) => {
                              const key = `${selectedMonth}:${entry.employeeId}`;
                              if (e.target.value === "") {
                                setLopOverrides((prev) => {
                                  const next = { ...prev };
                                  delete next[key];
                                  return next;
                                });
                                return;
                              }
                              const num = Number(e.target.value);
                              if (Number.isFinite(num)) {
                                setLopOverrides((prev) => ({
                                  ...prev,
                                  [key]: Math.min(31, Math.max(0, num)),
                                }));
                              }
                            }}
                            className="w-14 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right text-xs dark:border-slate-700 dark:bg-slate-950"
                          />
                        ) : (
                          entry.lopDays
                        )}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-rose-600 dark:text-rose-400">
                        {formatCurrencyINR(entry.lopDeduction)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrencyINR(entry.netSalary)}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge label={entry.status} />
                      </td>
                      <td className="no-print px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setPayslipEntry(entry)}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Payslip
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable Demo Payslip Modal */}
      <Modal
        open={Boolean(payslipEntry)}
        onClose={() => setPayslipEntry(null)}
        title="Demo Payslip Preview"
        subtitle="Printable PDF-ready payslip layout (illustrative synthetic data)"
        printable
        footer={
          <>
            <button
              type="button"
              onClick={() => setPayslipEntry(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#064e3b] to-[#0d9488] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-95"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save as PDF
            </button>
          </>
        }
      >
        {payslipEntry && (
          <div
            id="hrms-print-area"
            className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-900"
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="text-base font-bold text-slate-900">
                  PulseHR Assessment Demo Corp
                </p>
                <p className="text-[11px] text-slate-500">
                  DEMO PAYSLIP — {formatIsoMonthLabel(payslipEntry.month)} (NOT FOR OFFICIAL USE)
                </p>
              </div>
              <span className="rounded-full border border-amber-400 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                DEMO PAYSLIP ({payslipEntry.status.toUpperCase()})
              </span>
            </div>

            {(() => {
              const emp = empMap.get(payslipEntry.employeeId);
              return (
                <>
                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3">
                    <div>
                      <p className="text-slate-500">Employee Name</p>
                      <p className="font-semibold">{emp?.name ?? payslipEntry.employeeId}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Employee ID</p>
                      <p className="font-mono font-semibold">{emp?.employeeCode}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Department & Designation</p>
                      <p className="font-semibold">
                        {deptMap.get(emp?.departmentId ?? "")} · {emp?.designation}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Masked PAN / Bank (Demo)</p>
                      <p className="font-mono font-semibold">
                        {emp?.panMasked} · {emp?.bankAccountMasked}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 p-3">
                      <p className="mb-2 font-semibold text-slate-800">Earnings (Demo)</p>
                      <div className="space-y-1.5">
                        <div className="flex justify-between">
                          <span>Basic Salary</span>
                          <span className="tabular-nums font-medium">
                            {formatCurrencyINR(payslipEntry.basic)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>HRA</span>
                          <span className="tabular-nums font-medium">
                            {formatCurrencyINR(payslipEntry.hra)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Other Allowances</span>
                          <span className="tabular-nums font-medium">
                            {formatCurrencyINR(payslipEntry.otherAllowances)}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold">
                          <span>Gross Earnings</span>
                          <span className="tabular-nums">
                            {formatCurrencyINR(payslipEntry.grossSalary)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 p-3">
                      <p className="mb-2 font-semibold text-slate-800">Deductions (Demo Rates)</p>
                      <div className="space-y-1.5">
                        <div className="flex justify-between">
                          <span>
                            PF Employee ({(state.payrollConfig.pfEmployeeRate * 100).toFixed(1)}% Basic)
                          </span>
                          <span className="tabular-nums font-medium">
                            {formatCurrencyINR(payslipEntry.pfEmployee)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>
                            ESI Employee ({(state.payrollConfig.esiEmployeeRate * 100).toFixed(2)}% ≤{" "}
                            {formatCurrencyINR(state.payrollConfig.esiGrossCeiling)})
                          </span>
                          <span className="tabular-nums font-medium">
                            {formatCurrencyINR(payslipEntry.esiEmployee)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Professional Tax & TDS (Demo)</span>
                          <span className="tabular-nums font-medium">
                            {formatCurrencyINR(
                              payslipEntry.professionalTax + payslipEntry.tdsDemo
                            )}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>
                            LOP ({payslipEntry.lopDays}d ÷ {state.payrollConfig.lopDivisor})
                          </span>
                          <span className="tabular-nums font-medium text-rose-600">
                            {formatCurrencyINR(payslipEntry.lopDeduction)}
                          </span>
                        </div>
                        <div className="flex justify-between border-t border-slate-200 pt-1.5 font-bold">
                          <span>Total Deductions</span>
                          <span className="tabular-nums">
                            {formatCurrencyINR(payslipEntry.totalDeductions)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between rounded-lg bg-emerald-50 px-4 py-3 text-emerald-950">
                    <div>
                      <p className="text-[11px] uppercase tracking-wide">
                        Net Payable (Demo Computation)
                      </p>
                      <p className="text-[10px] text-emerald-800">
                        Employer Contributions (Info): PF {formatCurrencyINR(payslipEntry.pfEmployer)} ·
                        ESI {formatCurrencyINR(payslipEntry.esiEmployer)}
                      </p>
                    </div>
                    <p className="text-xl font-bold tabular-nums">
                      {formatCurrencyINR(payslipEntry.netSalary)}
                    </p>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </Modal>

      {/* Configurable Demo Statutory Rates Modal */}
      <Modal
        open={ratesOpen}
        onClose={() => setRatesOpen(false)}
        title="Configure Demo Payroll Statutory Rates"
        subtitle="Illustrative configurable demo rates. Recalculate Draft payroll after saving."
        footer={
          <>
            <button
              type="button"
              onClick={() => setRatesOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={saveRates}
              className="rounded-lg bg-gradient-to-r from-[#064e3b] to-[#0d9488] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              Save Demo Rates
            </button>
          </>
        }
      >
        <div className="grid gap-4 text-xs sm:grid-cols-2">
          <div>
            <label htmlFor="rate-pf-ee" className="block font-medium">
              PF Employee Rate (%)
            </label>
            <input
              id="rate-pf-ee"
              type="number"
              step={0.5}
              value={Number((draftConfig.pfEmployeeRate * 100).toFixed(2))}
              onChange={(e) =>
                setDraftConfig((c) => ({
                  ...c,
                  pfEmployeeRate: Number(e.target.value) / 100,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="rate-pf-er" className="block font-medium">
              PF Employer Rate (%)
            </label>
            <input
              id="rate-pf-er"
              type="number"
              step={0.5}
              value={Number((draftConfig.pfEmployerRate * 100).toFixed(2))}
              onChange={(e) =>
                setDraftConfig((c) => ({
                  ...c,
                  pfEmployerRate: Number(e.target.value) / 100,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="rate-esi-ee" className="block font-medium">
              ESI Employee Rate (%)
            </label>
            <input
              id="rate-esi-ee"
              type="number"
              step={0.05}
              value={Number((draftConfig.esiEmployeeRate * 100).toFixed(2))}
              onChange={(e) =>
                setDraftConfig((c) => ({
                  ...c,
                  esiEmployeeRate: Number(e.target.value) / 100,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="rate-esi-cap" className="block font-medium">
              ESI Gross Ceiling (INR)
            </label>
            <input
              id="rate-esi-cap"
              type="number"
              value={draftConfig.esiGrossCeiling}
              onChange={(e) =>
                setDraftConfig((c) => ({
                  ...c,
                  esiGrossCeiling: Number(e.target.value),
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="rate-lop-div" className="block font-medium">
              LOP Working Days Divisor
            </label>
            <input
              id="rate-lop-div"
              type="number"
              min={1}
              max={31}
              value={draftConfig.lopDivisor}
              onChange={(e) =>
                setDraftConfig((c) => ({ ...c, lopDivisor: Number(e.target.value) }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="rate-pt" className="block font-medium">
              Demo Professional Tax (INR)
            </label>
            <input
              id="rate-pt"
              type="number"
              min={0}
              value={draftConfig.professionalTaxDemo}
              onChange={(e) =>
                setDraftConfig((c) => ({
                  ...c,
                  professionalTaxDemo: Number(e.target.value),
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
