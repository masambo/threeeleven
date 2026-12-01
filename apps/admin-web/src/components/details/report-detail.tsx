"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import type { Doc, Id } from "@311-security/backend/convex/_generated/dataModel";
import { usePaginatedQuery, useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { modalInputClassName } from "@/components/operations/action-modal";
import {
  DetailDrawer,
  DetailList,
  DetailSection,
  PhoneLink,
  PhotoGrid,
} from "@/components/operations/detail-drawer";
import { MiniMap } from "@/components/operations/mini-map";
import { StatusChip } from "@/components/operations/status-chip";
import { useAction } from "@/components/operations/toast";
import { formatLabel, shortId, timeAgo } from "@/lib/live-operations-data";

type ReportStatus = Doc<"crimeReports">["status"];
const STATUSES: ReportStatus[] = ["pending", "investigating", "resolved", "closed"];

export function ReportDetail({
  onClose,
  reportId,
}: {
  onClose: () => void;
  reportId: Id<"crimeReports"> | null;
}) {
  const detail = useQuery(
    api.crimeReports.getForAdmin,
    reportId ? { reportId } : "skip",
  );
  return (
    <DetailDrawer
      isOpen={reportId !== null}
      onClose={onClose}
      subtitle={
        detail?.report
          ? `${shortId("CR", detail.report._id)} · submitted ${timeAgo(detail.report._creationTime)}`
          : undefined
      }
      title={detail?.report.title ?? "Crime report"}
    >
      {detail === undefined ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : detail === null ? (
        <p className="text-sm text-slate-500">This report no longer exists.</p>
      ) : (
        // Keyed so the form resets when a different report is opened.
        <ReportBody detail={detail} key={detail.report._id} />
      )}
    </DetailDrawer>
  );
}

function ReportBody({
  detail,
}: {
  detail: NonNullable<FunctionReturnType<typeof api.crimeReports.getForAdmin>>;
}) {
  const { report } = detail;
  const updateStatus = useMutation(api.crimeReports.updateStatus);
  const { run, isRunning } = useAction();
  const officers = usePaginatedQuery(
    api.users.list,
    { role: "admin" },
    { initialNumItems: 50 },
  );

  const [status, setStatus] = useState<ReportStatus>(report.status);
  const [officerId, setOfficerId] = useState<string>(report.assignedOfficerId ?? "");
  const [notes, setNotes] = useState(report.resolutionNotes ?? "");

  const officerOptions = officers.results.filter(
    (officer) => officer.isActive && (officer.region === report.region || officer.role === "super_admin"),
  );
  const isDirty =
    status !== report.status ||
    officerId !== (report.assignedOfficerId ?? "") ||
    notes.trim() !== (report.resolutionNotes ?? "");

  const save = () => {
    void run(
      () =>
        updateStatus({
          reportId: report._id,
          status,
          assignedOfficerId: officerId ? (officerId as Id<"users">) : undefined,
          resolutionNotes: notes.trim() || undefined,
        }),
      "Report updated",
    );
  };

  return (
    <>
      <div className="mb-5 flex flex-wrap gap-2">
        <StatusChip label={formatLabel(report.status)} />
        <StatusChip label={formatLabel(report.severity)} />
      </div>

      <DetailSection title="What happened">
        <p className="whitespace-pre-wrap rounded-lg border border-slate-200 p-3 text-sm leading-6 text-slate-800">
          {report.description}
        </p>
      </DetailSection>

      <DetailSection title="Details">
        <DetailList
          items={[
            ["Type", formatLabel(report.crimeType)],
            ["When", new Date(report.incidentAt).toLocaleString()],
            ["Where", [report.city, report.region].filter(Boolean).join(", ")],
            ["Landmark", report.locationDescription],
            [
              "Reported by",
              report.isAnonymous ? (
                <span className="text-slate-500">Anonymous (identity hidden)</span>
              ) : (
                detail.reporter?.fullName
              ),
            ],
            ["Phone", report.isAnonymous ? undefined : <PhoneLink key="p" phone={detail.reporter?.phoneNumber} />],
          ]}
        />
      </DetailSection>

      {report.latitude !== undefined && report.longitude !== undefined ? (
        <DetailSection title="Location">
          <MiniMap latitude={report.latitude} longitude={report.longitude} />
        </DetailSection>
      ) : null}

      <DetailSection title={`Evidence (${detail.evidence.length})`}>
        <PhotoGrid urls={detail.evidence} />
      </DetailSection>

      <DetailSection title="Case handling">
        <div className="flex flex-col gap-3 rounded-lg border border-slate-200 p-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
            Status
            <select
              className={modalInputClassName()}
              onChange={(event) => setStatus(event.target.value as ReportStatus)}
              value={status}
            >
              {STATUSES.map((option) => (
                <option key={option} value={option}>
                  {formatLabel(option)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
            Assigned officer
            <select
              className={modalInputClassName()}
              onChange={(event) => setOfficerId(event.target.value)}
              value={officerId}
            >
              <option value="">Unassigned</option>
              {officerOptions.map((officer) => (
                <option key={officer._id} value={officer._id}>
                  {officer.fullName}
                </option>
              ))}
              {officerId && !officerOptions.some((officer) => officer._id === officerId) ? (
                <option value={officerId}>{detail.officer?.fullName ?? "Current officer"}</option>
              ) : null}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
            Notes
            <textarea
              className={`${modalInputClassName()} min-h-24 py-2`}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Findings, actions taken, resolution…"
              value={notes}
            />
          </label>
          <p className="text-xs text-slate-500">
            The reporter is notified when the status changes.
          </p>
          <div className="flex justify-end">
            <button
              className="h-10 rounded-md bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-50"
              disabled={!isDirty || isRunning}
              onClick={save}
              type="button"
            >
              {isRunning ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      </DetailSection>
    </>
  );
}
