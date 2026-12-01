"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import type { Id } from "@311-security/backend/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { modalInputClassName } from "@/components/operations/action-modal";
import {
  DetailDrawer,
  DetailList,
  DetailSection,
  PhoneLink,
  PhotoGrid,
} from "@/components/operations/detail-drawer";
import { StatusChip } from "@/components/operations/status-chip";
import { useAction, useToast } from "@/components/operations/toast";
import { formatLabel, shortId, timeAgo } from "@/lib/live-operations-data";

export function MissingDetail({
  onClose,
  reportId,
}: {
  onClose: () => void;
  reportId: Id<"missingReports"> | null;
}) {
  const detail = useQuery(
    api.missingReports.getForAdmin,
    reportId ? { reportId } : "skip",
  );
  const review = useMutation(api.missingReports.review);
  const { run, isRunning } = useAction();
  const { showToast } = useToast();
  const [notes, setNotes] = useState("");

  const report = detail?.report;
  const decide = (status: "approved" | "rejected") => {
    if (!report) return;
    if (status === "rejected" && !notes.trim()) {
      showToast("Add a reason so the reporter knows why it was rejected.", "error");
      return;
    }
    void run(async () => {
      await review({
        reportId: report._id,
        status,
        adminNotes: notes.trim() || (status === "approved" ? "Approved for publication" : undefined),
      });
      setNotes("");
    }, status === "approved" ? "Report approved and published" : "Report rejected");
  };

  return (
    <DetailDrawer
      footer={
        report?.status === "pending" ? (
          <div className="flex flex-col gap-3">
            <textarea
              aria-label="Review notes"
              className={`${modalInputClassName()} min-h-20 py-2`}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Review notes (required when rejecting; shared with the reporter)"
              value={notes}
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                className="h-10 rounded-md border border-red-300 bg-white px-4 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                disabled={isRunning}
                onClick={() => decide("rejected")}
                type="button"
              >
                Reject
              </button>
              <button
                className="h-10 rounded-md bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                disabled={isRunning}
                onClick={() => decide("approved")}
                type="button"
              >
                Approve &amp; publish
              </button>
            </div>
          </div>
        ) : report ? (
          <p className="text-sm text-slate-600">
            {formatLabel(report.status)}
            {report.adminNotes ? ` — “${report.adminNotes}”` : ""}
          </p>
        ) : null
      }
      isOpen={reportId !== null}
      onClose={() => {
        setNotes("");
        onClose();
      }}
      subtitle={report ? `${shortId("MR", report._id)} · submitted ${timeAgo(report._creationTime)}` : undefined}
      title={report?.title ?? "Missing / lost report"}
    >
      {detail === undefined ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : detail === null || !report ? (
        <p className="text-sm text-slate-500">This report no longer exists.</p>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap gap-2">
            <StatusChip label={formatLabel(report.status)} />
            <StatusChip label={formatLabel(report.reportType)} tone="brand" />
          </div>

          <DetailSection title={`Photos (${detail.photos.length})`}>
            <PhotoGrid urls={detail.photos} />
          </DetailSection>

          <DetailSection title="Description">
            <p className="whitespace-pre-wrap rounded-lg border border-slate-200 p-3 text-sm leading-6 text-slate-800">
              {report.description}
            </p>
          </DetailSection>

          <DetailSection title="Details">
            <DetailList
              items={[
                ["Person", report.personName],
                ["Age", report.age !== undefined ? String(report.age) : undefined],
                ["Last seen", report.lastSeenLocation],
                ["Last seen at", report.lastSeenAt ? new Date(report.lastSeenAt).toLocaleString() : undefined],
                ["Region", report.region ?? "Not set"],
              ]}
            />
          </DetailSection>

          <DetailSection title="Contact">
            <DetailList
              items={[
                ["Reporter", detail.reporter?.fullName],
                ["Contact phone", <PhoneLink key="c" phone={report.contactPhone ?? detail.reporter?.phoneNumber} />],
                ["Contact email", report.contactEmail ?? detail.reporter?.email],
              ]}
            />
          </DetailSection>
        </>
      )}
    </DetailDrawer>
  );
}
