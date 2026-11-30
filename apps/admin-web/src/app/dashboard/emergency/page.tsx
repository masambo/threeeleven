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

export default function EmergencyPage() {
  const updateStatus = useMutation(api.emergencyAlerts.updateStatus);
  const { run, isRunning } = useAction();
  const emergencyAlertsResult = useQuery(
    api.emergencyAlerts.activeForAdmin,
    LIST_PAGE_ARGS,
  );
  const emergencyAlerts = pageItems(emergencyAlertsResult);
  const metrics = emergencyMetrics(emergencyAlerts);

  const handleAction = (row: DataTableRow) => {
    const alertId = row.id as Id<"emergencyAlerts">;
    const alert = emergencyAlerts.find((item) => item._id === alertId);
    if (!alert) {
      return;
    }
    const nextStatus = alert.status === "active" ? "responding" : "resolved";
    void run(
      () => updateStatus({ alertId, status: nextStatus }),
      nextStatus === "responding"
        ? `${row.cells[0]}: responders marked as on the way`
        : `${row.cells[0]} resolved`,
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Emergency response" title="SOS Alerts" />

      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard
          label="Active"
          tone="emergency"
          trend={`${metrics.unassigned} not yet acknowledged`}
          value={metrics.active}
        />
        <MetricCard label="Following up" tone="warning" value={metrics.responding} />
        <MetricCard label="Community notices" tone="safety" value={metrics.services} />
      </div>

      <DataTable
        columns={["ID", "Type", "Location", "Status", "Age", "Action"]}
        emptyMessage="No active SOS alerts"
        isActionDisabled={() => isRunning}
        isLoading={emergencyAlertsResult === undefined}
        onAction={handleAction}
        rows={emergencyAlertRows(emergencyAlerts)}
        statusColumns={[3]}
      />
    </div>
  );
}
