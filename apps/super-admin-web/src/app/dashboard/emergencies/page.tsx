"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import type { Id } from "@311-security/backend/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { DataTable } from "@/components/operations/data-table";
import { MetricCard } from "@/components/operations/metric-card";
import { PageHeader } from "@/components/operations/page-header";
import { useAction } from "@/components/operations/toast";
import type { DataTableRow } from "@/lib/table-rows";
import {
  LIST_PAGE_ARGS,
  emergencyAlertRows,
  emergencyMetrics,
  pageItems,
} from "@/lib/live-operations-data";

export default function EmergenciesPage() {
  const updateStatus = useMutation(api.emergencyAlerts.updateStatus);
  const { run, isRunning } = useAction();
  const emergencyAlertsResult = useQuery(
    api.emergencyAlerts.activeForAdmin,
    LIST_PAGE_ARGS,
  );
  const emergencyAlerts = pageItems(emergencyAlertsResult);
  const metrics = emergencyMetrics(emergencyAlerts);

  const handleAction = (row: DataTableRow) => {
    const alert = emergencyAlerts.find((item) => item._id === row.id);
    if (!alert) {
      return;
    }
    const nextStatus = alert.status === "active" ? "responding" : "resolved";
    void run(
      () =>
        updateStatus({
          alertId: row.id as Id<"emergencyAlerts">,
          status: nextStatus,
        }),
      nextStatus === "responding"
        ? `${row.cells[0]}: responders marked as on the way`
        : `${row.cells[0]} resolved`,
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Platform escalations" title="Emergency Queue" />

      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard label="Active" tone="emergency" value={metrics.active} />
        <MetricCard label="Responding" tone="warning" value={metrics.responding} />
        <MetricCard label="Services notified" tone="safety" value={metrics.services} />
      </div>

      <DataTable
        columns={["ID", "Type", "Location", "Status", "Age", "Action"]}
        emptyMessage="No active emergency alerts"
        isActionDisabled={() => isRunning}
        isLoading={emergencyAlertsResult === undefined}
        onAction={handleAction}
        rows={emergencyAlertRows(emergencyAlerts)}
        statusColumns={[3]}
      />
    </div>
  );
}
