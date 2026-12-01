"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import type { Id } from "@311-security/backend/convex/_generated/dataModel";
import { usePaginatedQuery, useQuery } from "convex/react";
import { useState } from "react";
import { MissingDetail } from "@/components/details/missing-detail";
import { DataTable, loadMoreFrom } from "@/components/operations/data-table";
import { MetricCard } from "@/components/operations/metric-card";
import { PageHeader } from "@/components/operations/page-header";
import type { DataTableRow } from "@/lib/table-rows";
import { missingReportRows } from "@/lib/live-operations-data";

export default function MissingReportsPage() {
  const [openReportId, setOpenReportId] = useState<Id<"missingReports"> | null>(null);
  const reports = usePaginatedQuery(
    api.missingReports.listForAdmin,
    {},
    { initialNumItems: 25 },
  );
  const counts = useQuery(api.missingReports.counts);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Review queue" title="Missing And Lost Reports" />

      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard
          label="Awaiting review"
          tone="warning"
          value={counts ? String(counts.pending) : "…"}
        />
        <MetricCard
          label="Published"
          tone="safety"
          value={counts ? String(counts.approved) : "…"}
        />
        <MetricCard
          label="Rejected"
          tone="muted"
          value={counts ? String(counts.rejected) : "…"}
        />
      </div>

      <DataTable
        columns={["ID", "Type", "Region", "Status", "Submitted", "Action"]}
        emptyMessage="No missing or lost reports yet"
        isLoading={reports.status === "LoadingFirstPage"}
        loadMore={loadMoreFrom(reports)}
        onAction={(row: DataTableRow) => setOpenReportId(row.id as Id<"missingReports">)}
        rows={missingReportRows(reports.results).map((row) => ({
          ...row,
          action: row.action === "Approve & publish" ? "Review" : "Open",
          cells: [
            ...row.cells.slice(0, -1),
            row.action === "Approve & publish" ? "Review" : "Open",
          ],
        }))}
        statusColumns={[3]}
      />

      <MissingDetail onClose={() => setOpenReportId(null)} reportId={openReportId} />
    </div>
  );
}
