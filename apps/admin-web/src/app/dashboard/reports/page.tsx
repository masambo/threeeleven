"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import type { Doc, Id } from "@311-security/backend/convex/_generated/dataModel";
import { usePaginatedQuery, useQuery } from "convex/react";
import { useState } from "react";
import { DataTable, loadMoreFrom } from "@/components/operations/data-table";
import { ReportDetail } from "@/components/details/report-detail";
import { MetricCard } from "@/components/operations/metric-card";
import { PageHeader } from "@/components/operations/page-header";
import type { DataTableRow } from "@/lib/table-rows";
import { crimeReportRows, formatLabel } from "@/lib/live-operations-data";

type ReportStatus = Doc<"crimeReports">["status"];
const STATUS_FILTERS: Array<ReportStatus | "all"> = [
  "all",
  "pending",
  "investigating",
  "resolved",
  "closed",
];

function countLabel(value: number | undefined, capped: boolean | undefined) {
  if (value === undefined) return "…";
  return capped && value >= 1000 ? "1000+" : String(value);
}

export default function ReportsPage() {
  const [openReportId, setOpenReportId] = useState<Id<"crimeReports"> | null>(null);
  const [statusFilter, setStatusFilter] = useState<ReportStatus | "all">("all");
  const reports = usePaginatedQuery(
    api.crimeReports.listForAdmin,
    statusFilter === "all" ? {} : { status: statusFilter },
    { initialNumItems: 25 },
  );
  const counts = useQuery(api.crimeReports.counts);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Report management" title="Crime Reports">
        <label className="flex items-center gap-2 text-sm font-medium text-slate-600">
          Status
          <select
            className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            onChange={(event) =>
              setStatusFilter(event.target.value as ReportStatus | "all")
            }
            value={statusFilter}
          >
            {STATUS_FILTERS.map((status) => (
              <option key={status} value={status}>
                {status === "all" ? "All statuses" : formatLabel(status)}
              </option>
            ))}
          </select>
        </label>
      </PageHeader>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <MetricCard
          label="Pending"
          tone="warning"
          value={countLabel(counts?.pending, counts?.capped)}
        />
        <MetricCard
          label="Investigating"
          tone="brand"
          value={countLabel(counts?.investigating, counts?.capped)}
        />
        <MetricCard
          label="Resolved"
          tone="safety"
          value={countLabel(counts?.resolved, counts?.capped)}
        />
        <MetricCard
          label="Critical (open)"
          tone="emergency"
          value={countLabel(counts?.criticalOpen, counts?.capped)}
        />
      </div>

      <DataTable
        columns={["ID", "Type", "Region", "Status", "Severity", "Action"]}
        emptyMessage={
          statusFilter === "all"
            ? "No crime reports in your region yet"
            : `No ${statusFilter} reports`
        }
        isLoading={reports.status === "LoadingFirstPage"}
        loadMore={loadMoreFrom(reports)}
        onAction={(row: DataTableRow) => setOpenReportId(row.id as Id<"crimeReports">)}
        rows={crimeReportRows(reports.results).map((row) => ({
          ...row,
          action: "Open",
          cells: [...row.cells.slice(0, -1), "Open"],
        }))}
      />

      <ReportDetail onClose={() => setOpenReportId(null)} reportId={openReportId} />
    </div>
  );
}
