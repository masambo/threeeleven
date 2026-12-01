"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import type { Id } from "@311-security/backend/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import {
  DetailDrawer,
  DetailList,
  DetailSection,
  PhoneLink,
} from "@/components/operations/detail-drawer";
import { MiniMap } from "@/components/operations/mini-map";
import { StatusChip } from "@/components/operations/status-chip";
import { useAction } from "@/components/operations/toast";
import { formatLabel, shortId, timeAgo } from "@/lib/live-operations-data";

type AlertStatus = "active" | "responding" | "resolved" | "false_alarm";

export function EmergencyDetail({
  alertId,
  onClose,
}: {
  alertId: Id<"emergencyAlerts"> | null;
  onClose: () => void;
}) {
  const detail = useQuery(
    api.emergencyAlerts.getForAdmin,
    alertId ? { alertId } : "skip",
  );
  const updateStatus = useMutation(api.emergencyAlerts.updateStatus);
  const { run, isRunning } = useAction();

  const alert = detail?.alert;
  const setStatus = (status: AlertStatus, message: string) => {
    if (!alert) return;
    if (
      status === "false_alarm" &&
      !window.confirm("Mark this SOS as a false alarm? It will be closed and live tracking stops.")
    ) {
      return;
    }
    void run(() => updateStatus({ alertId: alert._id, status }), message);
  };

  const isOpen = alertId !== null;
  const title = alert ? `${formatLabel(alert.type)} SOS` : "SOS alert";

  return (
    <DetailDrawer
      footer={
        alert?.isActive ? (
          <div className="flex flex-wrap gap-2">
            {alert.status === "active" ? (
              <button
                className="h-10 rounded-md bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                disabled={isRunning}
                onClick={() => setStatus("responding", "Marked as responding")}
                type="button"
              >
                Mark responding
              </button>
            ) : null}
            <button
              className="h-10 rounded-md border border-green-300 bg-white px-4 text-sm font-semibold text-green-700 transition hover:bg-green-50 disabled:opacity-60"
              disabled={isRunning}
              onClick={() => setStatus("resolved", "SOS resolved")}
              type="button"
            >
              Mark resolved
            </button>
            <button
              className="h-10 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
              disabled={isRunning}
              onClick={() => setStatus("false_alarm", "Marked as false alarm")}
              type="button"
            >
              False alarm
            </button>
          </div>
        ) : alert ? (
          <p className="text-sm text-slate-600">
            This SOS is closed ({formatLabel(alert.status).toLowerCase()}).
          </p>
        ) : null
      }
      isOpen={isOpen}
      onClose={onClose}
      subtitle={alert ? `${shortId("EA", alert._id)} · raised ${timeAgo(alert.triggeredAt)}` : undefined}
      title={title}
    >
      {detail === undefined ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : detail === null || !alert ? (
        <p className="text-sm text-slate-500">This alert no longer exists.</p>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <StatusChip label={formatLabel(alert.status)} />
            {alert.isActive ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600">
                <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                Live location sharing
              </span>
            ) : null}
          </div>

          <DetailSection title="Person in need">
            <DetailList
              items={[
                ["Name", detail.person?.fullName ?? "Unknown user"],
                ["Phone", <PhoneLink key="phone" phone={detail.person?.phoneNumber} />],
                ["Email", detail.person?.email],
                ["Details", alert.description],
                ["Landmark", alert.locationDescription],
              ]}
            />
          </DetailSection>

          <DetailSection title="Location">
            {alert.latitude !== undefined && alert.longitude !== undefined ? (
              <>
                <MiniMap
                  accuracyMeters={alert.locationAccuracy}
                  latitude={alert.latitude}
                  longitude={alert.longitude}
                  tone="emergency"
                  trail={detail.trail}
                />
                <p className="mt-2 text-xs text-slate-500">
                  {alert.lastLocationAt !== undefined
                    ? `Last GPS fix ${timeAgo(alert.lastLocationAt)} · ${detail.trail.length} trail points`
                    : "Only the initial location was sent (no live tracking yet)."}
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-500">
                No GPS location was shared. Call the person or their contacts to locate them.
              </p>
            )}
          </DetailSection>

          <DetailSection title="Emergency contacts">
            {detail.contacts.length === 0 ? (
              <p className="text-sm text-slate-500">No emergency contacts saved.</p>
            ) : (
              <DetailList
                items={detail.contacts.map((contact) => [
                  `${contact.name} (${formatLabel(contact.relationship).toLowerCase()})`,
                  <PhoneLink key={contact.phoneNumber} phone={contact.phoneNumber} />,
                ])}
              />
            )}
          </DetailSection>

          <DetailSection title="Timeline">
            <DetailList
              items={[
                ["Raised", new Date(alert.triggeredAt).toLocaleString()],
                ["Resolved", alert.resolvedAt ? new Date(alert.resolvedAt).toLocaleString() : undefined],
                ["Region", alert.region ?? "Not set"],
              ]}
            />
          </DetailSection>
        </>
      )}
    </DetailDrawer>
  );
}
