"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import type { Id } from "@311-security/backend/convex/_generated/dataModel";
import { usePaginatedQuery, useMutation, useQuery } from "convex/react";
import { DataTable, loadMoreFrom } from "@/components/operations/data-table";
import { MetricCard } from "@/components/operations/metric-card";
import { PageHeader } from "@/components/operations/page-header";
import { useAction } from "@/components/operations/toast";
import type { DataTableRow } from "@/lib/table-rows";
import { missingReportRows } from "@/lib/live-operations-data";

export default function MissingReportsPage() {
  const reviewReport = useMutation(api.missingReports.review);
  const { run, isRunning } = useAction();
  const reports = usePaginatedQuery(
    api.missingReports.listForAdmin,
    {},
    { initialNumItems: 25 },
  );
  const counts = useQuery(api.missingReports.counts);

  const isPending = (row: DataTableRow) =>
    reports.results.find((item) => item._id === row.id)?.status === "pending";

  const handleAction = (row: DataTableRow) => {
    if (!isPending(row)) {
      return;
    }
    void run(
      () =>
        reviewReport({
          reportId: row.id as Id<"missingReports">,
          status: "approved",
          adminNotes: "Approved from admin review queue",
        }),
      `${row.cells[0]} approved and published`,
    );
  };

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
        isActionDisabled={(row) => isRunning || !isPending(row)}
        isLoading={reports.status === "LoadingFirstPage"}
        loadMore={loadMoreFrom(reports)}
        onAction={handleAction}
        rows={missingReportRows(reports.results)}
        statusColumns={[3]}
      />
    </div>
  );
}
