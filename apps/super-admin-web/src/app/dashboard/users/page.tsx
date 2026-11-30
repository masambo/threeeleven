"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import type { Doc } from "@311-security/backend/convex/_generated/dataModel";
import { usePaginatedQuery, useMutation, useQuery } from "convex/react";
import { Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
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
import { formatLabel, shortId } from "@/lib/live-operations-data";
import type { DataTableRow } from "@/lib/table-rows";

type ManagedRole = "user" | "admin";

function rowsFor(users: Array<Doc<"users">>): DataTableRow[] {
  return users.map((user) => {
    const needsRegion = user.role === "admin" && user.region === undefined;
    return {
      id: user._id,
      action: user.role === "super_admin" ? "Protected" : "Manage",
      cells: [
        shortId(user.role === "user" ? "USR" : "ADM", user._id),
        user.fullName,
        needsRegion ? "⚠ No region" : (user.region ?? "—"),
        formatLabel(user.role),
        !user.isActive ? "Inactive" : user.isVerified ? "Verified" : "Pending",
        user.role === "super_admin" ? "Protected" : "Manage",
      ],
    };
  });
}

export default function UsersPage() {
  const updateRole = useMutation(api.users.updateRole);
  const { run, isRunning } = useAction();
  const { showToast } = useToast();
  const regions = useQuery(api.regions.list);
  const counts = useQuery(api.users.counts);

  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const [includeInactive, setIncludeInactive] = useState(false);
  const users = usePaginatedQuery(
    api.users.list,
    {
      ...(deferredSearch ? { search: deferredSearch } : {}),
      includeInactive,
    },
    { initialNumItems: 25 },
  );

  const [editing, setEditing] = useState<Doc<"users"> | null>(null);
  const [role, setRole] = useState<ManagedRole>("user");
  const [region, setRegion] = useState("");
  const [isActive, setIsActive] = useState(true);
  const regionNames = (regions ?? []).map((item) => item.name);

  const openEditor = (row: DataTableRow) => {
    const user = users.results.find((item) => item._id === row.id);
    if (!user || user.role === "super_admin") {
      return;
    }
    setEditing(user);
    setRole(user.role === "admin" ? "admin" : "user");
    setRegion(user.region ?? "");
    setIsActive(user.isActive);
  };

  const handleSave = () => {
    if (editing === null) return;
    if (role === "admin" && region === "") {
      showToast("Choose a region before making this user an admin.", "error");
      return;
    }
    const target = editing;
    void run(async () => {
      await updateRole({
        userId: target._id,
        role,
        region: region || undefined,
        isActive,
        isVerified: role === "admin" ? true : undefined,
      });
      setEditing(null);
    }, `${target.fullName} updated`);
  };

  const countLabel = (value: number | undefined) =>
    value === undefined ? "…" : counts?.capped ? `${value}+` : String(value);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Identity and access" title="Users & Admins">
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <label className="flex h-10 w-full items-center gap-2 rounded-md border border-[var(--color-operations-border)] bg-[#061927] px-3 text-sm focus-within:border-[var(--color-brand)] sm:w-64">
            <Search aria-hidden className="text-slate-400" size={16} />
            <span className="sr-only">Search users by name</span>
            <input
              className="flex-1 bg-transparent text-white placeholder:text-slate-500 focus:outline-none"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name"
              type="search"
              value={search}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              checked={includeInactive}
              className="h-4 w-4 accent-[var(--color-brand)]"
              onChange={(event) => setIncludeInactive(event.target.checked)}
              type="checkbox"
            />
            Show deactivated
          </label>
        </div>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard label="Total users" tone="brand" value={countLabel(counts?.total)} />
        <MetricCard label="Admins" tone="safety" value={countLabel(counts?.admins)} />
        <MetricCard
          label="Admins without a region"
          tone={counts?.withoutRegion ? "emergency" : "muted"}
          trend={counts?.withoutRegion ? "They can't use the admin console yet" : undefined}
          value={countLabel(counts?.withoutRegion)}
        />
      </div>

      <DataTable
        columns={["ID", "Name", "Region", "Role", "Status", "Action"]}
        emptyMessage={
          deferredSearch ? `No users match “${deferredSearch}”` : "No users found"
        }
        isActionDisabled={(row) => isRunning || row.action === "Protected"}
        isLoading={users.status === "LoadingFirstPage"}
        loadMore={loadMoreFrom(users)}
        onAction={openEditor}
        rows={rowsFor(users.results)}
      />

      <ActionModal
        isOpen={editing !== null}
        onClose={() => setEditing(null)}
        title={editing ? `Manage ${editing.fullName}` : "Manage user"}
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-slate-400">{editing?.email}</p>
          <ModalField label="Role">
            <select
              className={modalInputClassName()}
              onChange={(event) => setRole(event.target.value as ManagedRole)}
              value={role}
            >
              <option value="user">User</option>
              <option value="admin">Regional admin</option>
            </select>
          </ModalField>
          <ModalField label={role === "admin" ? "Region (required for admins)" : "Region"}>
            <select
              className={modalInputClassName()}
              onChange={(event) => setRegion(event.target.value)}
              value={region}
            >
              <option value="">{role === "admin" ? "Choose a region" : "No region"}</option>
              {regionNames.map((regionName) => (
                <option key={regionName} value={regionName}>
                  {regionName}
                </option>
              ))}
              {region !== "" && !regionNames.includes(region) ? (
                <option value={region}>{region} (not a configured region)</option>
              ) : null}
            </select>
          </ModalField>
          {regionNames.length === 0 ? (
            <p className="text-sm text-amber-300">
              No regions exist yet. Create one under “All regions” first.
            </p>
          ) : null}
          <label className="flex items-center gap-2 text-sm text-slate-200">
            <input
              checked={isActive}
              className="h-4 w-4 accent-[var(--color-brand)]"
              onChange={(event) => setIsActive(event.target.checked)}
              type="checkbox"
            />
            Account active
          </label>
        </div>
        <ModalActions
          isSubmitting={isRunning}
          onCancel={() => setEditing(null)}
          onSubmit={handleSave}
          submitLabel="Save changes"
        />
      </ActionModal>
    </div>
  );
}
