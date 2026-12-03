"use client";

import React, { useState } from "react";
import { ChartColumn, Table } from "lucide-react";

export interface TrendDataPoint {
  label: string;
  value: number;
  secondaryValue?: number;
  detail?: string;
}

export function AccessibleBarTrendChart({
  title,
  subtitle,
  data,
  unit = "%",
  maxValue = 100,
}: {
  title: string;
  subtitle?: string;
  data: TrendDataPoint[];
  unit?: string;
  maxValue?: number;
}) {
  const [viewMode, setViewMode] = useState<"chart" | "table">("chart");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chartHeight = 190;
  const chartWidth = 560;
  const padX = 38;
  const padTop = 18;
  const padBottom = 32;
  const plotHeight = chartHeight - padTop - padBottom;
  const plotWidth = chartWidth - padX * 2;
  const barStep = data.length > 0 ? plotWidth / data.length : plotWidth;
  const barWidth = Math.min(44, Math.max(18, barStep * 0.56));

  return (
    <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          )}
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setViewMode("chart")}
            aria-label={`Show ${title} as chart`}
            aria-pressed={viewMode === "chart"}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              viewMode === "chart"
                ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            }`}
          >
            <ChartColumn className="h-3.5 w-3.5" />
            Chart
          </button>
          <button
            type="button"
            onClick={() => setViewMode("table")}
            aria-label={`Show ${title} as accessible table`}
            aria-pressed={viewMode === "table"}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              viewMode === "table"
                ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            }`}
          >
            <Table className="h-3.5 w-3.5" />
            Table
          </button>
        </div>
      </div>

      {viewMode === "chart" ? (
        <div className="relative">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="h-52 w-full overflow-visible"
            role="img"
            aria-label={`${title}: ${data.map((d) => `${d.label} ${d.value}${unit}`).join(", ")}`}
          >
            {[0, 25, 50, 75, 100].map((tick) => {
              const ratio = tick / 100;
              const y = padTop + plotHeight * (1 - ratio);
              const valLabel = Math.round(maxValue * ratio);
              return (
                <g key={tick}>
                  <line
                    x1={padX}
                    x2={chartWidth - padX}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    strokeDasharray="3 3"
                    className="text-slate-200 dark:text-slate-800"
                  />
                  <text
                    x={padX - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-400 text-[10px] tabular-nums"
                  >
                    {valLabel}
                  </text>
                </g>
              );
            })}

            {data.map((d, idx) => {
              const clamped = Math.min(maxValue, Math.max(0, d.value));
              const barH = maxValue > 0 ? (clamped / maxValue) * plotHeight : 0;
              const xCenter = padX + barStep * idx + barStep / 2;
              const x = xCenter - barWidth / 2;
              const y = padTop + plotHeight - barH;
              const isHovered = hoveredIdx === idx;

              return (
                <g
                  key={d.label}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                  className="cursor-pointer"
                >
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={Math.max(2, barH)}
                    rx={6}
                    className={`transition-all ${
                      isHovered
                        ? "fill-teal-500 dark:fill-teal-400"
                        : "fill-teal-600/85 dark:fill-teal-500/85"
                    }`}
                  />
                  <text
                    x={xCenter}
                    y={y - 6}
                    textAnchor="middle"
                    className="fill-slate-700 text-[11px] font-semibold tabular-nums dark:fill-slate-200"
                  >
                    {d.value}
                    {unit}
                  </text>
                  <text
                    x={xCenter}
                    y={chartHeight - 10}
                    textAnchor="middle"
                    className="fill-slate-500 text-[11px] dark:fill-slate-400"
                  >
                    {d.label}
                  </text>
                </g>
              );
            })}
          </svg>

          {hoveredIdx !== null && data[hoveredIdx] && (
            <div className="mt-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <span className="font-semibold">{data[hoveredIdx].label}:</span>{" "}
              {data[hoveredIdx].value}
              {unit}
              {data[hoveredIdx].detail ? ` — ${data[hoveredIdx].detail}` : ""}
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-4 font-medium">Category</th>
                <th className="py-2 pr-4 font-medium">Value</th>
                <th className="py-2 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.map((d) => (
                <tr key={d.label}>
                  <td className="py-2 pr-4 font-medium text-slate-800 dark:text-slate-200">
                    {d.label}
                  </td>
                  <td className="py-2 pr-4 tabular-nums text-slate-700 dark:text-slate-300">
                    {d.value}
                    {unit}
                  </td>
                  <td className="py-2 text-xs text-slate-500 dark:text-slate-400">
                    {d.detail ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function DepartmentDistributionChart({
  title,
  items,
}: {
  title: string;
  items: Array<{ label: string; count: number; colorClass: string }>;
}) {
  const [viewMode, setViewMode] = useState<"chart" | "table">("chart");
  const total = items.reduce((acc, i) => acc + i.count, 0);

  return (
    <div className="saas-card rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {total} total employees across {items.length} departments
          </p>
        </div>
        <button
          type="button"
          onClick={() => setViewMode((m) => (m === "chart" ? "table" : "chart"))}
          aria-label={`Toggle ${title} table view`}
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white"
        >
          {viewMode === "chart" ? "Table View" : "Visual View"}
        </button>
      </div>

      {viewMode === "chart" ? (
        <div className="space-y-3">
          {items.map((item) => {
            const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {item.label}
                  </span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {item.count} ({pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${item.colorClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <th className="py-2 font-medium">Department</th>
              <th className="py-2 font-medium">Headcount</th>
              <th className="py-2 font-medium">Share</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((item) => {
              const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
              return (
                <tr key={item.label}>
                  <td className="py-2 font-medium text-slate-800 dark:text-slate-200">
                    {item.label}
                  </td>
                  <td className="py-2 tabular-nums text-slate-700 dark:text-slate-300">
                    {item.count}
                  </td>
                  <td className="py-2 tabular-nums text-slate-500 dark:text-slate-400">
                    {pct}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
