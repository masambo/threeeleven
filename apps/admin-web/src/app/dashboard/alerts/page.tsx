"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import type { Id } from "@311-security/backend/convex/_generated/dataModel";
import { usePaginatedQuery, useMutation, useQuery } from "convex/react";
import { ImagePlus, Megaphone, Plus } from "lucide-react";
import { useState } from "react";
import {
  ActionModal,
  ModalActions,
  ModalField,
  modalInputClassName,
} from "@/components/operations/action-modal";
import { DataTable, loadMoreFrom } from "@/components/operations/data-table";
import { MetricCard } from "@/components/operations/metric-card";
import { PageHeader } from "@/components/operations/page-header";
import { useAction, useToast } from "@/components/operations/toast";
import type { DataTableRow } from "@/lib/table-rows";
import { safetyAlertRows, safetyMetrics } from "@/lib/live-operations-data";

export default function AlertsPage() {
  const createAlert = useMutation(api.safetyAlerts.create);
  const generateUploadUrl = useMutation(api.storage.generateUploadUrl);
  const setActive = useMutation(api.safetyAlerts.setActive);
  const { run, isRunning: isSubmitting } = useAction();
  const { showToast } = useToast();
  const profile = useQuery(api.users.current);
  const regions = useQuery(api.regions.list);
  // Regional admins always publish to their own region.
  const lockedRegion = profile?.role === "admin" ? profile.region : undefined;
  const regionNames = (regions ?? []).map((item) => item.name);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [region, setRegion] = useState("Khomas");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [selectedImagePreview, setSelectedImagePreview] = useState<string | null>(null);
  const alerts = usePaginatedQuery(
    api.safetyAlerts.listForAdmin,
    {},
    { initialNumItems: 25 },
  );
  const safetyAlerts = alerts.results;
  const metrics = safetyMetrics(safetyAlerts);

  const handleAction = (row: DataTableRow) => {
    const alert = safetyAlerts.find((item) => item._id === row.id);
    if (!alert) {
      return;
    }
    void run(
      () =>
        setActive({
          alertId: row.id as Id<"safetyAlerts">,
          isActive: !alert.isActive,
        }),
      `“${alert.title}” ${alert.isActive ? "deactivated" : "reactivated"}`,
    );
  };

  const handleCreate = () => {
    const targetRegion = lockedRegion ?? region;
    const problem = !title.trim()
      ? "Add a title."
      : !message.trim()
        ? "Add a message."
        : selectedImage === null
          ? "Choose an image for the alert."
          : null;
    if (problem || selectedImage === null) {
      showToast(problem ?? "Choose an image for the alert.", "error");
      return;
    }

    void run(async () => {
      const uploadUrl = await generateUploadUrl({});
      const uploadResponse = await fetch(uploadUrl, {
        body: selectedImage,
        headers: {
          "Content-Type": selectedImage.type || "image/jpeg",
        },
        method: "POST",
      });

      if (!uploadResponse.ok) {
        throw new Error("Image upload failed. Check your connection and try again.");
      }

      const { storageId } = (await uploadResponse.json()) as {
        storageId: Id<"_storage">;
      };

      await createAlert({
        type: "public_safety",
        title: title.trim(),
        message: message.trim(),
        region: targetRegion,
        imageIds: [storageId],
        severity: "warning",
        priority: "high",
      });
      setTitle("");
      setMessage("");
      handleImageChange(undefined);
      setIsModalOpen(false);
    }, `Alert published to ${targetRegion}`);
  };

  const handleImageChange = (file: File | undefined) => {
    if (selectedImagePreview !== null) {
      URL.revokeObjectURL(selectedImagePreview);
    }

    if (file === undefined) {
      setSelectedImage(null);
      setSelectedImagePreview(null);
      return;
    }

    setSelectedImage(file);
    setSelectedImagePreview(URL.createObjectURL(file));
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Public communications" title="Safety Alerts">
        <button
          className="inline-flex h-10 items-center gap-2 rounded-md bg-[var(--color-brand)] px-4 text-sm font-bold text-[#03111d] transition hover:opacity-90"
          onClick={() => setIsModalOpen(true)}
          type="button"
        >
          <Plus aria-hidden size={16} />
          Create alert
        </button>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard
          icon={Megaphone}
          label="Active alerts"
          tone="brand"
          value={metrics.active}
        />
        <MetricCard label="Critical" tone="emergency" value={metrics.critical} />
        <MetricCard label="Expiring soon" tone="warning" value={metrics.expiring} />
      </div>

      <DataTable
        columns={["ID", "Title", "Region", "Severity", "Priority", "Action"]}
        emptyMessage="No safety alerts have been published"
        isActionDisabled={() => isSubmitting}
        isLoading={alerts.status === "LoadingFirstPage"}
        loadMore={loadMoreFrom(alerts)}
        onAction={handleAction}
        rows={safetyAlertRows(safetyAlerts)}
      />

      <ActionModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          handleImageChange(undefined);
        }}
        title="Create safety alert"
      >
        <div className="flex flex-col gap-4">
          <ModalField label="Title">
            <input
              className={modalInputClassName()}
              onChange={(event) => setTitle(event.target.value)}
              value={title}
            />
          </ModalField>
          <ModalField label="Message">
            <textarea
              className={`${modalInputClassName()} min-h-24 py-2`}
              onChange={(event) => setMessage(event.target.value)}
              value={message}
            />
          </ModalField>
          <ModalField label="Region">
            {lockedRegion !== undefined ? (
              <input
                className={`${modalInputClassName()} bg-slate-50 text-slate-600`}
                readOnly
                value={lockedRegion}
              />
            ) : (
              <select
                className={modalInputClassName()}
                onChange={(event) => setRegion(event.target.value)}
                value={regionNames.includes(region) ? region : ""}
              >
                <option disabled value="">
                  Choose a region
                </option>
                {regionNames.map((regionName) => (
                  <option key={regionName} value={regionName}>
                    {regionName}
                  </option>
                ))}
              </select>
            )}
          </ModalField>
          <ModalField label="Alert image">
            <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center transition hover:border-blue-400">
              {selectedImagePreview ? (
                <span
                  aria-label="Selected alert"
                  className="h-40 w-full rounded-md bg-cover bg-center"
                  role="img"
                  style={{ backgroundImage: `url(${selectedImagePreview})` }}
                />
              ) : (
                <>
                  <span className="grid h-11 w-11 place-items-center rounded-md bg-blue-50 text-blue-600">
                    <ImagePlus aria-hidden size={22} />
                  </span>
                  <span className="text-sm font-semibold text-slate-900">
                    Upload a safety alert image
                  </span>
                  <span className="text-xs text-slate-500">
                    JPG, PNG, or WebP image required before publishing
                  </span>
                </>
              )}
              <input
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(event) => handleImageChange(event.target.files?.[0])}
                type="file"
              />
            </label>
            {selectedImage ? (
              <p className="text-xs font-semibold text-slate-500">
                Selected: {selectedImage.name}
              </p>
            ) : null}
          </ModalField>
        </div>
        <ModalActions
          isSubmitting={isSubmitting}
          onCancel={() => {
            setIsModalOpen(false);
            handleImageChange(undefined);
          }}
          onSubmit={handleCreate}
          submitLabel={selectedImage ? "Publish alert" : "Upload image first"}
        />
      </ActionModal>
    </div>
  );
}
