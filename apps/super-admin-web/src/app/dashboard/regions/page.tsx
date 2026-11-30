"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import { useMutation, useQuery } from "convex/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import {
  ActionModal,
  ModalActions,
  ModalField,
  modalInputClassName,
} from "@/components/operations/action-modal";
import { DataTable } from "@/components/operations/data-table";
import { PageHeader } from "@/components/operations/page-header";
import { useAction, useToast } from "@/components/operations/toast";
import { regionRows } from "@/lib/live-operations-data";

export default function RegionsPage() {
  const createRegion = useMutation(api.regions.create);
  const regions = useQuery(api.regions.list);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { run, isRunning: isSubmitting } = useAction();
  const { showToast } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [latitude, setLatitude] = useState("-22.56");
  const [longitude, setLongitude] = useState("17.08");
  const regionItems = regions ?? [];

  const handleCreate = () => {
    const trimmed = name.trim();
    const lat = Number(latitude);
    const lng = Number(longitude);
    const problem = !trimmed
      ? "Give the region a name."
      : regionItems.some((item) => item.name.toLowerCase() === trimmed.toLowerCase())
        ? `A region called “${trimmed}” already exists.`
        : latitude.trim() === "" || !Number.isFinite(lat) || lat < -90 || lat > 90
          ? "Center latitude must be a number between -90 and 90."
          : longitude.trim() === "" || !Number.isFinite(lng) || lng < -180 || lng > 180
            ? "Center longitude must be a number between -180 and 180."
            : null;
    if (problem) {
      showToast(problem, "error");
      return;
    }

    void run(async () => {
      await createRegion({
        name: trimmed,
        description: description.trim() || undefined,
        centerLatitude: lat,
        centerLongitude: lng,
      });
      setName("");
      setDescription("");
      setIsModalOpen(false);
    }, `Region “${trimmed}” created`);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Regional coverage" title="All Regions">
        <button
          className="inline-flex h-10 items-center gap-2 rounded-md bg-[var(--color-brand)] px-4 text-sm font-bold text-[#03111d] transition hover:opacity-90"
          onClick={() => setIsModalOpen(true)}
          type="button"
        >
          <Plus aria-hidden size={16} />
          Add region
        </button>
      </PageHeader>

      <DataTable
        columns={["Region", "Center", "Map status"]}
        emptyMessage="No regions configured yet"
        isLoading={regions === undefined}
        rows={regionRows(regionItems)}
        statusColumns={[2]}
      />

      <ActionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create region"
      >
        <div className="flex flex-col gap-4">
          <ModalField label="Region name">
            <input
              className={modalInputClassName()}
              onChange={(event) => setName(event.target.value)}
              value={name}
            />
          </ModalField>
          <ModalField label="Description">
            <input
              className={modalInputClassName()}
              onChange={(event) => setDescription(event.target.value)}
              value={description}
            />
          </ModalField>
          <ModalField label="Center latitude">
            <input
              className={modalInputClassName()}
              onChange={(event) => setLatitude(event.target.value)}
              value={latitude}
            />
          </ModalField>
          <ModalField label="Center longitude">
            <input
              className={modalInputClassName()}
              onChange={(event) => setLongitude(event.target.value)}
              value={longitude}
            />
          </ModalField>
        </div>
        <ModalActions
          isSubmitting={isSubmitting}
          onCancel={() => setIsModalOpen(false)}
          onSubmit={handleCreate}
          submitLabel="Create region"
        />
      </ActionModal>
    </div>
  );
}
