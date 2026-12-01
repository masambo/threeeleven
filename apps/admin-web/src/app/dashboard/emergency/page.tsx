"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import type { Id } from "@311-security/backend/convex/_generated/dataModel";
import { useQuery } from "convex/react";
import { useState } from "react";
import { EmergencyDetail } from "@/components/details/emergency-detail";
import { DataTable } from "@/components/operations/data-table";
import { MetricCard } from "@/components/operations/metric-card";
import { PageHeader } from "@/components/operations/page-header";
import type { DataTableRow } from "@/lib/table-rows";
import {
  LIST_PAGE_ARGS,
  emergencyAlertRows,
  emergencyMetrics,
  pageItems,
} from "@/lib/live-operations-data";

export default function EmergencyPage() {
  const [openAlertId, setOpenAlertId] = useState<Id<"emergencyAlerts"> | null>(null);
  const emergencyAlertsResult = useQuery(
    api.emergencyAlerts.activeForAdmin,
    LIST_PAGE_ARGS,
  );
  const emergencyAlerts = pageItems(emergencyAlertsResult);
  const metrics = emergencyMetrics(emergencyAlerts);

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
        isLoading={emergencyAlertsResult === undefined}
        onAction={(row: DataTableRow) => setOpenAlertId(row.id as Id<"emergencyAlerts">)}
        rows={emergencyAlertRows(emergencyAlerts).map((row) => ({
          ...row,
          action: "Open",
          cells: [...row.cells.slice(0, -1), "Open"],
        }))}
        statusColumns={[3]}
      />

      <EmergencyDetail alertId={openAlertId} onClose={() => setOpenAlertId(null)} />
    </div>
  );
}
