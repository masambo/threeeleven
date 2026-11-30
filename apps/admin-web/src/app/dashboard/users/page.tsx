"use client";

import { api } from "@311-security/backend/convex/_generated/api";
import type { Id } from "@311-security/backend/convex/_generated/dataModel";
import { usePaginatedQuery, useMutation, useQuery } from "convex/react";
import { Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { DataTable, loadMoreFrom } from "@/components/operations/data-table";
import { MetricCard } from "@/components/operations/metric-card";
import { PageHeader } from "@/components/operations/page-header";
import { useAction } from "@/components/operations/toast";
import type { DataTableRow } from "@/lib/table-rows";
import { userRows } from "@/lib/live-operations-data";

export default function UsersPage() {
  const verifyUser = useMutation(api.users.verifyUser);
  const { run, isRunning } = useAction();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const users = usePaginatedQuery(
    api.users.list,
    deferredSearch ? { search: deferredSearch } : {},
    { initialNumItems: 25 },
  );
  const counts = useQuery(api.users.counts);

  const isVerified = (row: DataTableRow) =>
    users.results.find((user) => user._id === row.id)?.isVerified !== false;

  const handleAction = (row: DataTableRow) => {
    if (isVerified(row)) {
      return;
    }
    void run(
      () => verifyUser({ userId: row.id as Id<"users"> }),
      `${row.cells[1]} verified`,
    );
  };

  const countLabel = (value: number | undefined) =>
    value === undefined ? "…" : counts?.capped ? `${value}+` : String(value);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Identity and access" title="Users">
        <label className="flex h-10 w-full items-center gap-2 rounded-md border border-slate-200 bg-white px-3 text-sm focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 sm:w-72">
          <Search aria-hidden className="text-slate-400" size={16} />
          <span className="sr-only">Search users by name</span>
          <input
            className="flex-1 bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name"
            type="search"
            value={search}
          />
        </label>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard label="Registered users" tone="brand" value={countLabel(counts?.total)} />
        <MetricCard label="Admins" tone="safety" value={countLabel(counts?.admins)} />
        <MetricCard
          label="Pending verification"
          tone="warning"
          value={countLabel(counts?.unverified)}
        />
      </div>

      <DataTable
        columns={["ID", "Name", "Region", "Role", "Status", "Action"]}
        emptyMessage={
          deferredSearch
            ? `No users match “${deferredSearch}”`
            : "No users in your region yet"
        }
        isActionDisabled={(row) => isRunning || isVerified(row)}
        isLoading={users.status === "LoadingFirstPage"}
        loadMore={loadMoreFrom(users)}
        onAction={handleAction}
        rows={userRows(users.results)}
      />
    </div>
  );
}
