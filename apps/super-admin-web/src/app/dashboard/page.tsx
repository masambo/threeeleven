"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import { useQuery } from "convex/react";
import { MetricCard } from "@/components/operations/metric-card";
import { PageHeader } from "@/components/operations/page-header";
import {
  LIST_PAGE_ARGS,
  dashboardMetrics,
  pageItems,
} from "@/lib/live-operations-data";

export default function DashboardPage() {
  const emergencyAlertsResult = useQuery(
    api.emergencyAlerts.activeForAdmin,
    LIST_PAGE_ARGS,
  );
  const reportCounts = useQuery(api.crimeReports.counts);
  const safetyAlertsResult = useQuery(
    api.safetyAlerts.listForAdmin,
    LIST_PAGE_ARGS,
  );
  const regions = useQuery(api.regions.list);
  const userCounts = useQuery(api.users.counts);

  const emergencyAlerts = pageItems(emergencyAlertsResult);
  const safetyAlerts = pageItems(safetyAlertsResult);
  const regionItems = regions ?? [];

  const metrics = dashboardMetrics({
    emergencyAlerts,
    reportCounts,
    regions: regionItems,
    safetyAlerts,
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Platform command" title="Super Admin Dashboard" />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <MetricCard
            key={metric.label}
            label={metric.label}
            tone={metric.tone}
            trend={metric.trend}
            value={metric.value}
          />
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard
          label="Registered users"
          tone="brand"
          value={userCounts ? String(userCounts.total) : "…"}
        />
        <MetricCard
          label="Admins"
          tone="safety"
          trend={
            userCounts?.withoutRegion
              ? `${userCounts.withoutRegion} need a region`
              : undefined
          }
          value={userCounts ? String(userCounts.admins) : "…"}
        />
        <MetricCard
          label="Awaiting verification"
          tone="warning"
          value={userCounts ? String(userCounts.unverified) : "…"}
        />
      </div>
    </div>
  );
}
