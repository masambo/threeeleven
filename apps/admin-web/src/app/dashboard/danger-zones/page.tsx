"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import type { Id } from "@311-security/backend/convex/_generated/dataModel";
import { usePaginatedQuery, useMutation, useQuery } from "convex/react";
import { Plus } from "lucide-react";
import { useState } from "react";
import {
  ActionModal,
  ModalActions,
  ModalField,
  modalInputClassName,
} from "@/components/operations/action-modal";
import { DataTable, loadMoreFrom } from "@/components/operations/data-table";
import { MapPanel } from "@/components/operations/map-panel";
import { MetricCard } from "@/components/operations/metric-card";
import { PageHeader } from "@/components/operations/page-header";
import { useAction, useToast } from "@/components/operations/toast";
import type { DataTableRow } from "@/lib/table-rows";
import {
  LIST_PAGE_ARGS,
  dangerZoneRows,
  dangerZoneSignals,
  mapMarkers,
  pageItems,
} from "@/lib/live-operations-data";

export default function DangerZonesPage() {
  const createZone = useMutation(api.dangerZones.create);
  const setActive = useMutation(api.dangerZones.setActive);
  const { run, isRunning: isSubmitting } = useAction();
  const { showToast } = useToast();
  const profile = useQuery(api.users.current);
  // Regional admins can only create zones in their own region.
  const lockedRegion = profile?.role === "admin" ? profile.region : undefined;
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [region, setRegion] = useState("Khomas");
  const [city, setCity] = useState("Windhoek");
  const [latitude, setLatitude] = useState("-22.5609");
  const [longitude, setLongitude] = useState("17.0658");
  const [radius, setRadius] = useState("500");
  const [riskLevel, setRiskLevel] = useState<"low" | "medium" | "high" | "critical">("high");
  const [warningMessage, setWarningMessage] = useState("Exercise caution in this area");
  // Map shows live (active) zones; the table lists every zone so deactivated
  // ones can be switched back on.
  const dangerZonesResult = useQuery(api.dangerZones.active, LIST_PAGE_ARGS);
  const managedZones = usePaginatedQuery(
    api.dangerZones.listForAdmin,
    {},
    { initialNumItems: 25 },
  );
  const crimeReportsResult = useQuery(
    api.crimeReports.listForAdmin,
    LIST_PAGE_ARGS,
  );
  const emergencyAlertsResult = useQuery(
    api.emergencyAlerts.activeForAdmin,
    LIST_PAGE_ARGS,
  );
  const safetyAlertsResult = useQuery(
    api.safetyAlerts.listForAdmin,
    LIST_PAGE_ARGS,
  );
  const regions = useQuery(api.regions.list);
  const dangerZones = pageItems(dangerZonesResult);
  const crimeReports = pageItems(crimeReportsResult);
  const emergencyAlerts = pageItems(emergencyAlertsResult);
  const safetyAlerts = pageItems(safetyAlertsResult);
  const regionItems = regions ?? [];
  const signals = dangerZoneSignals(dangerZones);
  const regionNames = regionItems.map((item) => item.name);
  const markers = mapMarkers({
    crimeReports,
    dangerZones,
    emergencyAlerts,
    regions: regionItems,
    safetyAlerts,
  });

  const handleAction = (row: DataTableRow) => {
    const zone = managedZones.results.find((item) => item._id === row.id);
    if (!zone) {
      return;
    }
    void run(
      () =>
        setActive({
          dangerZoneId: row.id as Id<"dangerZones">,
          isActive: !zone.isActive,
        }),
      `${zone.name} ${zone.isActive ? "deactivated" : "reactivated"}`,
    );
  };

  const resetForm = () => {
    setName("");
    setLatitude("-22.5609");
    setLongitude("17.0658");
    setRadius("500");
    setRiskLevel("high");
    setWarningMessage("Exercise caution in this area");
  };

  const handleCreate = () => {
    const lat = Number(latitude);
    const lng = Number(longitude);
    const rad = Number(radius);
    const problem = !name.trim()
      ? "Give the zone a name."
      : latitude.trim() === "" || !Number.isFinite(lat) || lat < -90 || lat > 90
        ? "Latitude must be a number between -90 and 90."
        : longitude.trim() === "" || !Number.isFinite(lng) || lng < -180 || lng > 180
          ? "Longitude must be a number between -180 and 180."
          : !Number.isFinite(rad) || rad < 50 || rad > 20_000
            ? "Radius must be between 50 and 20,000 metres."
            : null;
    if (problem) {
      showToast(problem, "error");
      return;
    }

    void run(async () => {
      await createZone({
        name: name.trim(),
        geometryType: "circle",
        centerLatitude: lat,
        centerLongitude: lng,
        radiusMeters: Math.round(rad),
        riskLevel,
        region: lockedRegion ?? region,
        city,
        warningMessage: warningMessage.trim() || "Exercise caution in this area",
      });
      resetForm();
      setIsModalOpen(false);
    }, `Danger zone "${name.trim()}" created`);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Geospatial risk" title="Danger Zones">
        <button
          className="inline-flex h-10 items-center gap-2 rounded-md bg-[var(--color-brand)] px-4 text-sm font-bold text-[#03111d] transition hover:opacity-90"
          onClick={() => setIsModalOpen(true)}
          type="button"
        >
          <Plus aria-hidden size={16} />
          Add zone
        </button>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-2">
        {signals.map((signal) => (
          <MetricCard
            icon={signal.icon}
            key={signal.label}
            label={signal.label}
            tone={signal.tone}
            value={signal.value}
          />
        ))}
      </div>

      <MapPanel
        detailStats={[
          { label: "Active zones", value: `${dangerZones.length} mapped` },
          { label: "Regions", value: `${regionItems.length} configured` },
        ]}
        detailSubtitle="Active zones and recent activity"
        detailTitle="Danger zone map"
        markers={markers}
      />

      <DataTable
        columns={["ID", "Name", "Region", "Risk", "Geometry", "Action"]}
        emptyMessage="No danger zones yet. Use “Add zone” to create one."
        isActionDisabled={() => isSubmitting}
        isLoading={managedZones.status === "LoadingFirstPage"}
        loadMore={loadMoreFrom(managedZones)}
        onAction={handleAction}
        rows={dangerZoneRows(managedZones.results)}
        statusColumns={[3]}
      />

      <ActionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Add danger zone"
      >
        <div className="flex flex-col gap-4">
          <ModalField label="Zone / crime spot name">
            <input
              className={modalInputClassName()}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Katutura market area"
              value={name}
            />
          </ModalField>
          <ModalField label="Warning message">
            <input
              className={modalInputClassName()}
              onChange={(event) => setWarningMessage(event.target.value)}
              placeholder="Brief safety advisory for this zone"
              value={warningMessage}
            />
          </ModalField>
          <div className="grid grid-cols-2 gap-3">
            <ModalField label="Latitude">
              <input
                className={modalInputClassName()}
                inputMode="decimal"
                onChange={(event) => setLatitude(event.target.value)}
                placeholder="-22.5609"
                value={latitude}
              />
            </ModalField>
            <ModalField label="Longitude">
              <input
                className={modalInputClassName()}
                inputMode="decimal"
                onChange={(event) => setLongitude(event.target.value)}
                placeholder="17.0658"
                value={longitude}
              />
            </ModalField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <ModalField label="Radius (metres)">
              <input
                className={modalInputClassName()}
                inputMode="numeric"
                onChange={(event) => setRadius(event.target.value)}
                placeholder="500"
                value={radius}
              />
            </ModalField>
            <ModalField label="Risk level">
              <select
                className={modalInputClassName()}
                onChange={(event) =>
                  setRiskLevel(event.target.value as typeof riskLevel)
                }
                value={riskLevel}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </ModalField>
          </div>
          <div className="grid grid-cols-2 gap-3">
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
            <ModalField label="City">
              <input
                className={modalInputClassName()}
                onChange={(event) => setCity(event.target.value)}
                value={city}
              />
            </ModalField>
          </div>
        </div>
        <ModalActions
          isSubmitting={isSubmitting}
          onCancel={() => setIsModalOpen(false)}
          onSubmit={handleCreate}
          submitLabel="Create zone"
        />
      </ActionModal>
    </div>
  );
}
