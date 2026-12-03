"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  Key,
  Mail,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { Modal } from "@/components/ui/Modal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useHrms } from "@/context/HrmsContext";
import {
  downloadCsvFile,
  downloadXlsxFile,
  excelSerialToIsoDate,
  parseSpreadsheetFile,
} from "@/lib/export";
import { formatCurrencyINR } from "@/lib/hrms-engine";
import { type EmployeePayloadInput, validateEmployeeInput } from "@/lib/validators";
import type {
  Employee,
  EmployeeStatus,
  EmploymentType,
  GenderOption,
} from "@/types/hrms";

type SortKey = "employeeCode" | "name" | "departmentId" | "joiningDate" | "status";

const EMPTY_FORM: EmployeePayloadInput = {
  employeeCode: "",
  name: "",
  gender: "Female",
  designation: "",
  departmentId: "dept-it",
  joiningDate: "2026-12-01",
  exitDate: "",
  email: "",
  phone: "+91-90000-00",
  employmentType: "Full-Time",
  status: "Active",
  basic: 20000,
  hra: 8000,
  otherAllowances: 4000,
};

export function EmployeesView() {
  const {
    sessionUser,
    state,
    visibleEmployees,
    addEmployee,
    updateEmployee,
    deleteEmployees,
    importEmployees,
    sendMockWelcomeEmails,
    setActiveTab,
    confirm,
    notify,
    actionLoading,
  } = useHrms();

  const isAdmin = sessionUser?.role === "HR_ADMIN";

  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("employeeCode");
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [drawerEmployeeId, setDrawerEmployeeId] = useState<string | null>(null);
  const [createdCredentials, setCreatedCredentials] = useState<Employee | null>(null);

  const drawerEmployee = useMemo(
    () => visibleEmployees.find((e) => e.id === drawerEmployeeId) ?? null,
    [drawerEmployeeId, visibleEmployees]
  );

  // Add/Edit Modal
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState<EmployeePayloadInput>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Inline Quick Edit
  const [inlineId, setInlineId] = useState<string | null>(null);
  const [inlineDesignation, setInlineDesignation] = useState("");
  const [inlineStatus, setInlineStatus] = useState<EmployeeStatus>("Active");

  // Import Modal
  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<{
    validRows: EmployeePayloadInput[];
    errorRows: Array<{ rowNumber: number; label: string; errors: string[] }>;
  } | null>(null);

  const deptMap = useMemo(
    () => new Map(state.departments.map((d) => [d.id, d.name])),
    [state.departments]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleEmployees
      .filter((emp) => {
        if (deptFilter !== "ALL" && emp.departmentId !== deptFilter) return false;
        if (statusFilter !== "ALL" && emp.status !== statusFilter) return false;
        if (!q) return true;
        return (
          emp.name.toLowerCase().includes(q) ||
          emp.employeeCode.toLowerCase().includes(q) ||
          emp.email.toLowerCase().includes(q) ||
          emp.designation.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const valA =
          sortKey === "departmentId"
            ? (deptMap.get(a.departmentId) ?? "")
            : String(a[sortKey] ?? "");
        const valB =
          sortKey === "departmentId"
            ? (deptMap.get(b.departmentId) ?? "")
            : String(b[sortKey] ?? "");
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      });
  }, [deptFilter, deptMap, search, sortAsc, sortKey, statusFilter, visibleEmployees]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((a) => !a);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const toggleSelectAllPage = () => {
    const pageIds = pageRows.map((e) => e.id);
    const allSelected = pageIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of pageIds) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openAddModal = () => {
    const maxSuffix = state.employees.reduce((max, emp) => {
      const m = /(\d+)$/.exec(emp.employeeCode);
      const val = m ? Number(m[1]) : 0;
      return Number.isFinite(val) ? Math.max(max, val) : max;
    }, 110);
    const nextNum = Math.max(111, maxSuffix + 1);
    setEditingId(null);
    setFormState({
      ...EMPTY_FORM,
      employeeCode: `DEMO-EMP-${nextNum}`,
      phone: `+91-90000-00${nextNum}`,
    });
    setFormErrors({});
    setFormModalOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setEditingId(emp.id);
    setFormState({
      employeeCode: emp.employeeCode,
      name: emp.name,
      gender: emp.gender,
      designation: emp.designation,
      departmentId: emp.departmentId,
      joiningDate: emp.joiningDate,
      exitDate: emp.exitDate ?? "",
      email: emp.email,
      phone: emp.phone,
      employmentType: emp.employmentType,
      status: emp.status,
      basic: emp.salaryStructure.basic,
      hra: emp.salaryStructure.hra,
      otherAllowances: emp.salaryStructure.otherAllowances,
    });
    setFormErrors({});
    setFormModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clientErrors = validateEmployeeInput(
      formState,
      state.employees,
      editingId ?? undefined
    );
    if (Object.keys(clientErrors).length > 0) {
      setFormErrors(clientErrors);
      return;
    }

    if (editingId) {
      const res = await updateEmployee(editingId, formState);
      if (!res.ok) {
        if (res.fieldErrors) setFormErrors(res.fieldErrors);
        return;
      }
      setFormModalOpen(false);
    } else {
      const res = await addEmployee(formState);
      if (!res.ok) {
        if (res.fieldErrors) setFormErrors(res.fieldErrors);
        return;
      }
      setFormModalOpen(false);
      if (res.employee) {
        setCreatedCredentials(res.employee);
      }
    }
  };

  const copyDemoCredentials = async (emp: Employee) => {
    const text = `PulseHR Demo Portal Access\nName: ${emp.name}\nEmail ID: ${emp.email}\nDemo Passcode: ${emp.demoPortalPasscode ?? "DEMO-EMP-2026"}\nRole: Employee (Self-Service)`;
    try {
      await navigator.clipboard.writeText(text);
      notify("Demo credentials copied", "success", `${emp.email} / ${emp.demoPortalPasscode}`);
    } catch {
      notify("Copy ready", "info", `${emp.email} / ${emp.demoPortalPasscode}`);
    }
  };

  const handleDeleteSingle = async (emp: Employee) => {
    const ok = await confirm({
      title: "Confirm Delete Employee",
      message: `Are you sure you want to delete ${emp.name} (${emp.employeeCode})? This also removes their demo attendance, leave, and payroll entries.`,
      confirmLabel: "Delete Employee",
      tone: "danger",
    });
    if (ok) {
      await deleteEmployees([emp.id]);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(emp.id);
        return next;
      });
    }
  };

  const handleBulkDelete = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const ok = await confirm({
      title: `Delete ${ids.length} Selected Employee(s)?`,
      message:
        "This sensitive HR Admin action deletes all selected synthetic employee records and linked transactions.",
      confirmLabel: `Delete ${ids.length} Record(s)`,
      tone: "danger",
    });
    if (ok) {
      const success = await deleteEmployees(ids);
      if (success) setSelectedIds(new Set());
    }
  };

  const startInlineEdit = (emp: Employee) => {
    setInlineId(emp.id);
    setInlineDesignation(emp.designation);
    setInlineStatus(emp.status);
  };

  const saveInlineEdit = async (emp: Employee) => {
    if (!inlineDesignation.trim()) {
      notify("Designation is required", "error");
      return;
    }
    const res = await updateEmployee(emp.id, {
      employeeCode: emp.employeeCode,
      name: emp.name,
      gender: emp.gender,
      designation: inlineDesignation,
      departmentId: emp.departmentId,
      joiningDate: emp.joiningDate,
      exitDate: emp.exitDate,
      email: emp.email,
      phone: emp.phone,
      employmentType: emp.employmentType,
      status: inlineStatus,
      basic: emp.salaryStructure.basic,
      hra: emp.salaryStructure.hra,
      otherAllowances: emp.salaryStructure.otherAllowances,
    });
    if (res.ok) setInlineId(null);
  };

  const handleExport = (format: "csv" | "xlsx") => {
    const targetRows =
      selectedIds.size > 0
        ? filtered.filter((e) => selectedIds.has(e.id))
        : filtered;

    const headers = [
      "Employee ID",
      "Full Name",
      "Gender",
      "Department",
      "Designation",
      "Joining Date",
      "Email (Demo)",
      "Phone (Demo)",
      "Employment Type",
      "Status",
      "Basic (Demo)",
      "Gross (Demo)",
    ];
    const rows = targetRows.map((e) => [
      e.employeeCode,
      e.name,
      e.gender,
      deptMap.get(e.departmentId) ?? e.departmentId,
      e.designation,
      e.joiningDate,
      e.email,
      e.phone,
      e.employmentType,
      e.status,
      isAdmin || e.id === sessionUser?.employeeId ? e.salaryStructure.basic : "RESTRICTED",
      isAdmin || e.id === sessionUser?.employeeId
        ? e.salaryStructure.basic + e.salaryStructure.hra + e.salaryStructure.otherAllowances
        : "RESTRICTED",
    ]);

    if (format === "csv") {
      downloadCsvFile("demo-employees-master.csv", headers, rows);
    } else {
      downloadXlsxFile("demo-employees-master.xlsx", "Employees", headers, rows);
    }
    notify(`Exported ${targetRows.length} employee(s) to ${format.toUpperCase()}`, "success");
  };

  const downloadImportTemplate = (format: "csv" | "xlsx") => {
    const headers = [
      "EmployeeCode",
      "Name",
      "Gender",
      "DepartmentCode",
      "Designation",
      "JoiningDate",
      "Email",
      "Phone",
      "EmploymentType",
      "Status",
      "Basic",
      "HRA",
      "OtherAllowances",
    ];
    const sampleRows = [
      [
        "DEMO-EMP-201",
        "Neha Gupta (DEMO)",
        "Female",
        "ENG",
        "Frontend Developer",
        "2026-12-01",
        "neha.gupta@example.com",
        "+91-90000-00201",
        "Full-Time",
        "Active",
        22000,
        8800,
        4200,
      ],
    ];
    if (format === "csv") {
      downloadCsvFile("employee-import-template.csv", headers, sampleRows);
    } else {
      downloadXlsxFile("employee-import-template.xlsx", "Template", headers, sampleRows);
    }
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const matrix = await parseSpreadsheetFile(file);
      if (matrix.length < 2) {
        notify("Spreadsheet is empty", "error", "Include a header row and at least 1 data row.");
        return;
      }

      const headers = matrix[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
      const idxOf = (aliases: string[]) =>
        headers.findIndex((h) => aliases.some((a) => h.includes(a)));

      const codeIdx = idxOf(["employeecode", "empid", "employeeid", "code"]);
      const nameIdx = idxOf(["name", "fullname"]);
      const genderIdx = idxOf(["gender"]);
      const deptIdx = idxOf(["department", "dept"]);
      const desigIdx = idxOf(["designation", "role", "title"]);
      const joinIdx = idxOf(["joiningdate", "joindate"]);
      const emailIdx = idxOf(["email"]);
      const phoneIdx = idxOf(["phone", "mobile"]);
      const typeIdx = idxOf(["employmenttype", "type"]);
      const statusIdx = idxOf(["status"]);
      const basicIdx = idxOf(["basic"]);
      const hraIdx = idxOf(["hra"]);
      const allowIdx = idxOf(["otherallowances", "allowances"]);

      const validRows: EmployeePayloadInput[] = [];
      const errorRows: Array<{ rowNumber: number; label: string; errors: string[] }> = [];
      const tempCumulative = [...state.employees];

      matrix.slice(1).forEach((rawRow, rIdx) => {
        const getCol = (idx: number, fallback = "") =>
          idx >= 0 ? String(rawRow[idx] ?? "").trim() : fallback;

        const rawJoin = getCol(joinIdx, "2026-12-01");
        const parsedJoin =
          /^\d{5}$/.test(rawJoin) && Number(rawJoin) > 30000
            ? excelSerialToIsoDate(Number(rawJoin))
            : rawJoin;

        const deptToken = getCol(deptIdx, "ENG").toUpperCase();
        const matchedDept =
          state.departments.find(
            (d) =>
              d.code.toUpperCase() === deptToken ||
              d.name.toUpperCase() === deptToken ||
              d.id.toUpperCase() === deptToken
          ) ?? state.departments[1];

        const payload: EmployeePayloadInput = {
          employeeCode: getCol(codeIdx),
          name: getCol(nameIdx),
          gender: (getCol(genderIdx, "Prefer not to say") as GenderOption) || "Prefer not to say",
          designation: getCol(desigIdx),
          departmentId: matchedDept.id,
          joiningDate: parsedJoin,
          email: getCol(emailIdx),
          phone: getCol(phoneIdx, "+91-90000-00999"),
          employmentType: (getCol(typeIdx, "Full-Time") as EmploymentType) || "Full-Time",
          status: (getCol(statusIdx, "Active") as EmployeeStatus) || "Active",
          basic: Number(getCol(basicIdx, "18000")) || 0,
          hra: Number(getCol(hraIdx, "7200")) || 0,
          otherAllowances: Number(getCol(allowIdx, "4800")) || 0,
        };

        const rowErrs = validateEmployeeInput(payload, tempCumulative);
        if (Object.keys(rowErrs).length > 0) {
          errorRows.push({
            rowNumber: rIdx + 2,
            label: payload.name || payload.employeeCode || `Row ${rIdx + 2}`,
            errors: Object.values(rowErrs),
          });
        } else {
          validRows.push(payload);
          tempCumulative.push({
            id: `preview-${rIdx}`,
            employeeCode: payload.employeeCode,
            name: payload.name,
            gender: payload.gender,
            designation: payload.designation,
            departmentId: payload.departmentId,
            joiningDate: payload.joiningDate,
            exitDate: payload.exitDate,
            email: payload.email,
            phone: payload.phone,
            employmentType: payload.employmentType,
            status: payload.status,
            aadhaarMasked: "XXXX XXXX 0000",
            panMasked: "DEMOXX0000A",
            bankAccountMasked: "XXXX-XXXX-0000",
            salaryStructure: {
              basic: payload.basic,
              hra: payload.hra,
              otherAllowances: payload.otherAllowances,
            },
            isDemoRecord: true,
            createdAt: "",
            updatedAt: "",
            modifiedBy: "",
          });
        }
      });

      setImportPreview({ validRows, errorRows });
    } catch (err) {
      notify(
        "Failed to read file",
        "error",
        err instanceof Error ? err.message : "Invalid CSV/XLSX file."
      );
    } finally {
      e.target.value = "";
    }
  };

  const commitImport = async () => {
    if (!importPreview || importPreview.validRows.length === 0) return;
    const res = await importEmployees(importPreview.validRows);
    if (res.ok) {
      setImportOpen(false);
      setImportPreview(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="saas-card no-print flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="search"
                aria-label="Search employees"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search ID, name, email, role..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:focus:bg-slate-900"
              />
            </div>

            <select
              aria-label="Filter by department"
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="ALL">All Departments</option>
              {state.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="ALL">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Exited">Exited</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleExport("csv")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport("xlsx")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Printer className="h-3.5 w-3.5" />
              PDF
            </button>
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setImportPreview(null);
                    setImportOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Import CSV/XLSX
                </button>
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#064e3b] via-[#0f766e] to-[#0d9488] px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-teal-700/20 transition hover:-translate-y-0.5"
                >
                  <Plus className="h-4 w-4" />
                  Add Employee
                </button>
              </>
            )}
          </div>
        </div>

        {/* Bulk Action Bar (HR Admin Only) */}
        {isAdmin && selectedIds.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-teal-50 px-4 py-2.5 text-xs dark:bg-teal-950/50">
            <span className="font-semibold text-teal-900 dark:text-teal-200">
              {selectedIds.size} employee(s) selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => sendMockWelcomeEmails(Array.from(selectedIds))}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 font-medium text-slate-700 shadow-xs hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Mail className="h-3.5 w-3.5" />
                Send Demo Notice
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-2.5 py-1.5 font-semibold text-white hover:bg-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Selected
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Main Printable Table */}
      <div
        id="hrms-print-area"
        className="saas-card overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold">
              Employee Master Directory ({filtered.length})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              DEMO SYNTHETIC DATA ONLY — Aadhaar, PAN & Bank details are masked placeholders.
            </p>
          </div>
          {!isAdmin && (
            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
              Read-only RBAC view ({sessionUser?.role})
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                {isAdmin && (
                  <th className="no-print w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all visible employees on page"
                      checked={
                        pageRows.length > 0 && pageRows.every((e) => selectedIds.has(e.id))
                      }
                      onChange={toggleSelectAllPage}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600"
                    />
                  </th>
                )}
                {(
                  [
                    ["employeeCode", "Emp ID"],
                    ["name", "Name & Email"],
                    ["departmentId", "Department"],
                    ["joiningDate", "Joined"],
                    ["status", "Status"],
                  ] as Array<[SortKey, string]>
                ).map(([key, label]) => (
                  <th key={key} className="px-4 py-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort(key)}
                      className="inline-flex items-center gap-1 hover:text-teal-700 dark:hover:text-teal-400"
                    >
                      {label}
                      <ArrowUpDown className="h-3 w-3 opacity-60" />
                    </button>
                  </th>
                ))}
                <th className="px-4 py-3 font-semibold">Designation</th>
                <th className="px-4 py-3 font-semibold">Contact (Demo)</th>
                <th className="no-print px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-10 text-center text-sm text-slate-500">
                    No matching demo employees found. Try clearing filters.
                  </td>
                </tr>
              ) : (
                pageRows.map((emp) => {
                  const isInline = inlineId === emp.id;
                  return (
                    <tr
                      key={emp.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                    >
                      {isAdmin && (
                        <td className="no-print px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Select ${emp.name}`}
                            checked={selectedIds.has(emp.id)}
                            onChange={() => toggleSelectOne(emp.id)}
                            className="h-4 w-4 rounded border-slate-300 text-teal-600"
                          />
                        </td>
                      )}
                      <td className="px-4 py-3 font-mono text-xs font-medium text-slate-700 dark:text-slate-300">
                        {emp.employeeCode}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {emp.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{emp.email}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                        {deptMap.get(emp.departmentId) ?? emp.departmentId}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-xs text-slate-600 dark:text-slate-400">
                        {emp.joiningDate}
                      </td>
                      <td className="px-4 py-3">
                        {isInline ? (
                          <select
                            aria-label="Edit inline status"
                            value={inlineStatus}
                            onChange={(e) => setInlineStatus(e.target.value as EmployeeStatus)}
                            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                          >
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                            <option value="Exited">Exited</option>
                          </select>
                        ) : (
                          <StatusBadge label={emp.status} />
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                        {isInline ? (
                          <input
                            type="text"
                            aria-label="Edit inline designation"
                            value={inlineDesignation}
                            onChange={(e) => setInlineDesignation(e.target.value)}
                            className="w-40 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                          />
                        ) : (
                          <div>
                            <p>{emp.designation}</p>
                            <p className="text-[11px] text-slate-400">{emp.employmentType}</p>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-xs text-slate-600 dark:text-slate-400">
                        {emp.phone}
                      </td>
                      <td className="no-print px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDrawerEmployeeId(emp.id)}
                            aria-label={`View ${emp.name} details`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-teal-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-teal-400"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {isAdmin && !isInline && (
                            <>
                              <button
                                type="button"
                                onClick={() => startInlineEdit(emp)}
                                aria-label={`Quick inline edit ${emp.name}`}
                                title="Inline Quick Edit"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600 dark:text-slate-400 dark:hover:bg-slate-800"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(emp)}
                                aria-label={`Full edit ${emp.name}`}
                                className="rounded-lg px-2 py-1 text-[11px] font-medium text-teal-700 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSingle(emp)}
                                aria-label={`Delete ${emp.name}`}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/60"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          {isAdmin && isInline && (
                            <>
                              <button
                                type="button"
                                disabled={actionLoading}
                                onClick={() => saveInlineEdit(emp)}
                                className="rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                disabled={actionLoading}
                                onClick={() => setInlineId(null)}
                                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] disabled:opacity-50 dark:border-slate-700"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950"
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={25}>25</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span>
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-200 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Employee Details Drawer */}
      <Drawer
        open={Boolean(drawerEmployee)}
        onClose={() => setDrawerEmployeeId(null)}
        title={drawerEmployee?.name ?? ""}
        subtitle={
          drawerEmployee
            ? `${drawerEmployee.employeeCode} · ${deptMap.get(drawerEmployee.departmentId)}`
            : ""
        }
      >
        {drawerEmployee && (
          <div className="space-y-5 text-sm">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
              <strong>DEMO RECORD:</strong> PII fields below are synthetic masked placeholders.
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="text-slate-500">Gender</p>
                <p className="mt-0.5 font-semibold">{drawerEmployee.gender}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="text-slate-500">Employment Type</p>
                <p className="mt-0.5 font-semibold">{drawerEmployee.employmentType}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="text-slate-500">Joining Date</p>
                <p className="mt-0.5 font-semibold tabular-nums">{drawerEmployee.joiningDate}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="text-slate-500">Status</p>
                <div className="mt-1">
                  <StatusBadge label={drawerEmployee.status} />
                </div>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Masked Demo Identifiers
              </p>
              <div className="flex justify-between">
                <span className="text-slate-500">Aadhaar (Masked)</span>
                <code className="font-mono">{drawerEmployee.aadhaarMasked}</code>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">PAN (Masked)</span>
                <code className="font-mono">{drawerEmployee.panMasked}</code>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Bank Account (Demo)</span>
                <code className="font-mono">{drawerEmployee.bankAccountMasked}</code>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Demo Monthly Salary Structure
              </p>
              {isAdmin || drawerEmployee.id === sessionUser?.employeeId ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Basic</span>
                    <span className="tabular-nums font-medium">
                      {formatCurrencyINR(drawerEmployee.salaryStructure.basic)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">HRA</span>
                    <span className="tabular-nums font-medium">
                      {formatCurrencyINR(drawerEmployee.salaryStructure.hra)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Other Allowances</span>
                    <span className="tabular-nums font-medium">
                      {formatCurrencyINR(drawerEmployee.salaryStructure.otherAllowances)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold dark:border-slate-700">
                    <span>Gross Monthly (Demo)</span>
                    <span className="tabular-nums">
                      {formatCurrencyINR(
                        drawerEmployee.salaryStructure.basic +
                          drawerEmployee.salaryStructure.hra +
                          drawerEmployee.salaryStructure.otherAllowances
                      )}
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-amber-600 dark:text-amber-400">
                  Restricted by RBAC: salary figures are visible only to HR Admin or self.
                </p>
              )}
            </div>

            <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-xs dark:border-teal-900/60 dark:bg-teal-950/30">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 font-semibold text-teal-900 dark:text-teal-200">
                  <Key className="h-3.5 w-3.5" />
                  Employee Portal Access (Demo)
                </p>
                {(isAdmin || drawerEmployee.id === sessionUser?.employeeId) &&
                  drawerEmployee.status === "Active" && (
                    <button
                      type="button"
                      onClick={() => copyDemoCredentials(drawerEmployee)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-teal-800 shadow-xs hover:bg-teal-100 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-950"
                    >
                      <Copy className="h-3 w-3" />
                      Copy Login
                    </button>
                  )}
              </div>
              {isAdmin || drawerEmployee.id === sessionUser?.employeeId ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-400">Login Email ID</span>
                    <code className="font-mono font-semibold">{drawerEmployee.email}</code>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-400">Demo Passcode</span>
                    <code className="font-mono font-semibold">
                      {drawerEmployee.demoPortalPasscode ?? "DEMO-EMP-2026"}
                    </code>
                  </div>
                </>
              ) : (
                <p className="text-amber-700 dark:text-amber-400">
                  Restricted by RBAC: portal passcodes are visible only to HR Admin or self.
                </p>
              )}
            </div>

            <div className="rounded-xl bg-slate-50 p-3 text-[11px] text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
              <p>Last Modified By: {drawerEmployee.modifiedBy}</p>
              <p>Updated: {drawerEmployee.updatedAt.slice(0, 19).replace("T", " ")}</p>
            </div>
          </div>
        )}
      </Drawer>

      {/* Add / Edit Employee Modal */}
      <Modal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={editingId ? "Edit Demo Employee" : "Add New Demo Employee"}
        subtitle="Creates employee profile and automatically initializes Onboarding & Induction checklists."
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="employee-form"
              disabled={actionLoading}
              className="rounded-lg bg-gradient-to-r from-[#064e3b] to-[#0d9488] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              {actionLoading ? "Saving..." : editingId ? "Save Changes" : "Create Employee"}
            </button>
          </>
        }
      >
        <form id="employee-form" onSubmit={handleFormSubmit} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium" htmlFor="emp-code">
              Employee ID *
            </label>
            <input
              id="emp-code"
              type="text"
              value={formState.employeeCode}
              onChange={(e) =>
                setFormState((s) => ({ ...s, employeeCode: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {formErrors.employeeCode && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.employeeCode}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium" htmlFor="emp-name">
              Full Name (Demo) *
            </label>
            <input
              id="emp-name"
              type="text"
              value={formState.name}
              onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
              placeholder="e.g. Kabir Rao (DEMO)"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {formErrors.name && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.name}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium" htmlFor="emp-dept">
              Department *
            </label>
            <select
              id="emp-dept"
              value={formState.departmentId}
              onChange={(e) =>
                setFormState((s) => ({ ...s, departmentId: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {state.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium" htmlFor="emp-desig">
              Designation *
            </label>
            <input
              id="emp-desig"
              type="text"
              value={formState.designation}
              onChange={(e) =>
                setFormState((s) => ({ ...s, designation: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {formErrors.designation && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.designation}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium" htmlFor="emp-email">
              Demo Email *
            </label>
            <input
              id="emp-email"
              type="email"
              value={formState.email}
              onChange={(e) => setFormState((s) => ({ ...s, email: e.target.value }))}
              placeholder="name@example.com"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {formErrors.email && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.email}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium" htmlFor="emp-phone">
              Demo Phone *
            </label>
            <input
              id="emp-phone"
              type="text"
              value={formState.phone}
              onChange={(e) => setFormState((s) => ({ ...s, phone: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {formErrors.phone && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.phone}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium" htmlFor="emp-join">
              Joining Date *
            </label>
            <input
              id="emp-join"
              type="date"
              value={formState.joiningDate}
              onChange={(e) =>
                setFormState((s) => ({ ...s, joiningDate: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {formErrors.joiningDate && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.joiningDate}</p>
            )}
          </div>

          {formState.status === "Exited" && (
            <div>
              <label className="block text-xs font-medium" htmlFor="emp-exit">
                Exit Date
              </label>
              <input
                id="emp-exit"
                type="date"
                value={formState.exitDate ?? ""}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, exitDate: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {formErrors.exitDate && (
                <p className="mt-1 text-xs text-rose-600">{formErrors.exitDate}</p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium" htmlFor="emp-gender">
              Gender
            </label>
            <select
              id="emp-gender"
              value={formState.gender}
              onChange={(e) =>
                setFormState((s) => ({ ...s, gender: e.target.value as GenderOption }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Non-Binary">Non-Binary</option>
              <option value="Prefer not to say">Prefer not to say</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium" htmlFor="emp-type">
              Employment Type
            </label>
            <select
              id="emp-type"
              value={formState.employmentType}
              onChange={(e) =>
                setFormState((s) => ({
                  ...s,
                  employmentType: e.target.value as EmploymentType,
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="Full-Time">Full-Time</option>
              <option value="Contract">Contract</option>
              <option value="Intern">Intern</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium" htmlFor="emp-status">
              Status
            </label>
            <select
              id="emp-status"
              value={formState.status}
              onChange={(e) => {
                const nextStatus = e.target.value as EmployeeStatus;
                setFormState((s) => ({
                  ...s,
                  status: nextStatus,
                  exitDate: nextStatus === "Exited" ? s.exitDate : "",
                }));
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Exited">Exited</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium" htmlFor="emp-basic">
              Demo Basic Salary (INR)
            </label>
            <input
              id="emp-basic"
              type="number"
              min={0}
              value={formState.basic}
              onChange={(e) => setFormState((s) => ({ ...s, basic: Number(e.target.value) }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {formErrors.basic && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.basic}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium" htmlFor="emp-hra">
              Demo HRA (INR)
            </label>
            <input
              id="emp-hra"
              type="number"
              min={0}
              value={formState.hra}
              onChange={(e) => setFormState((s) => ({ ...s, hra: Number(e.target.value) }))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {formErrors.hra && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.hra}</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium" htmlFor="emp-allow">
              Demo Other Allowances (INR)
            </label>
            <input
              id="emp-allow"
              type="number"
              min={0}
              value={formState.otherAllowances}
              onChange={(e) =>
                setFormState((s) => ({ ...s, otherAllowances: Number(e.target.value) }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {formErrors.otherAllowances && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.otherAllowances}</p>
            )}
          </div>
        </form>
      </Modal>

      {/* Import CSV / XLSX Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Demo Employees (CSV / Excel .xlsx)"
        subtitle="Upload synthetic employee records matching the template schema. All rows are validated before saving."
        footer={
          <>
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!importPreview || importPreview.validRows.length === 0 || actionLoading}
              onClick={commitImport}
              className="rounded-lg bg-gradient-to-r from-[#064e3b] to-[#0d9488] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-40"
            >
              Import {importPreview?.validRows.length ?? 0} Valid Row(s)
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
            <span>Need a starting template?</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => downloadImportTemplate("csv")}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
              >
                Download CSV Template
              </button>
              <button
                type="button"
                onClick={() => downloadImportTemplate("xlsx")}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
              >
                Download XLSX Template
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="employee-import-file"
              className="block font-medium text-slate-700 dark:text-slate-200"
            >
              Choose .csv or .xlsx file
            </label>
            <input
              id="employee-import-file"
              type="file"
              accept=".csv,.xlsx"
              onChange={handleImportFileChange}
              className="mt-2 block w-full rounded-xl border border-dashed border-slate-300 p-4 text-xs dark:border-slate-700"
            />
          </div>

          {importPreview && (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <StatusBadge
                  label={`${importPreview.validRows.length} Valid`}
                  tone="green"
                />
                {importPreview.errorRows.length > 0 && (
                  <StatusBadge
                    label={`${importPreview.errorRows.length} Error(s)`}
                    tone="red"
                  />
                )}
              </div>

              {importPreview.errorRows.length > 0 && (
                <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                  {importPreview.errorRows.map((err) => (
                    <p key={err.rowNumber}>
                      <strong>Row {err.rowNumber} ({err.label}):</strong>{" "}
                      {err.errors.join(" ")}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Newly Onboarded Employee Demo Credentials Modal */}
      <Modal
        open={Boolean(createdCredentials)}
        onClose={() => setCreatedCredentials(null)}
        title="Employee Onboarded — Demo Portal Credentials"
        subtitle="Share these synthetic self-service login details with the new hire (or test via Switch Demo Role)."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setCreatedCredentials(null);
                setActiveTab("onboarding");
              }}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium dark:border-slate-700"
            >
              Open Onboarding Checklist
            </button>
            <button
              type="button"
              onClick={() => {
                if (createdCredentials) {
                  sendMockWelcomeEmails([createdCredentials.id]);
                }
                setCreatedCredentials(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#064e3b] to-[#0d9488] px-3.5 py-2 text-xs font-semibold text-white shadow-xs"
            >
              <Mail className="h-3.5 w-3.5" />
              Send Demo Welcome Notice
            </button>
          </>
        }
      >
        {createdCredentials && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
              <strong>{createdCredentials.name}</strong> ({createdCredentials.employeeCode}) has
              been added along with Onboarding Documents &amp; Induction tasks.
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Login Email ID</span>
                <code className="font-mono font-bold text-slate-900 dark:text-white">
                  {createdCredentials.email}
                </code>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Temporary Demo Passcode</span>
                <code className="rounded bg-amber-100 px-2 py-0.5 font-mono font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-300">
                  {createdCredentials.demoPortalPasscode}
                </code>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Assigned Portal Role</span>
                <StatusBadge label="Employee" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500">
                To test logging in as this new employee, choose{" "}
                <strong>Switch Demo Role (Keep Edits)</strong> from the top-right profile menu.
              </p>
              <button
                type="button"
                onClick={() => copyDemoCredentials(createdCredentials)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
