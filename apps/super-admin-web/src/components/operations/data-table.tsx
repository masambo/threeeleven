import { ArrowUpRight } from "lucide-react";
import type { DataTableRow } from "@/lib/table-rows";
import { StatusChip } from "./status-chip";

export type LoadMoreState = {
  canLoadMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
};

export function DataTable({
  columns,
  emptyMessage = "No records found",
  isLoading = false,
  isActionDisabled,
  loadMore,
  onAction,
  rows,
  statusColumns = [3, 4],
}: {
  columns: string[];
  emptyMessage?: string;
  isLoading?: boolean;
  /** Disable the action button for rows where it would do nothing. */
  isActionDisabled?: (row: DataTableRow) => boolean;
  loadMore?: LoadMoreState;
  onAction?: (row: DataTableRow) => void;
  rows: DataTableRow[];
  /** Column indexes rendered as status chips. */
  statusColumns?: number[];
}) {
  // The last column holds the action button only when the table has actions.
  const actionIndex = onAction ? columns.length - 1 : -1;

  return (
    <div className="overflow-hidden rounded-lg border border-[var(--color-operations-border)] bg-[var(--color-operations-panel)]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead className="bg-[#061927] text-xs uppercase tracking-wide text-slate-400">
            <tr>
              {columns.map((column) => (
                <th className="whitespace-nowrap px-4 py-3 font-bold" key={column}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading
              ? Array.from({ length: 5 }).map((_, rowIndex) => (
                  <tr className="border-t border-[var(--color-operations-border)]" key={`loading-${rowIndex}`}>
                    {columns.map((column) => (
                      <td className="px-4 py-3" key={`${column}-${rowIndex}`}>
                        <span className="block h-4 w-full max-w-28 animate-pulse rounded bg-slate-700" />
                      </td>
                    ))}
                  </tr>
                ))
              : null}
            {!isLoading && rows.length === 0 ? (
              <tr className="border-t border-[var(--color-operations-border)]">
                <td
                  className="px-4 py-8 text-center text-sm text-slate-400"
                  colSpan={columns.length}
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : null}
            {!isLoading &&
              rows.map((row) => (
                <tr
                  className="border-t border-[var(--color-operations-border)] transition hover:bg-[var(--color-operations-panel-subtle)]"
                  key={row.id}
                >
                  {row.cells.map((cell, index) => (
                    <td className="px-4 py-3" key={`${row.id}-${index}`}>
                      {index === actionIndex ? (
                        <button
                          className="inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-md border border-[var(--color-operations-border)] px-2.5 text-xs font-bold text-slate-200 transition hover:border-[var(--color-brand)] hover:text-[var(--color-brand)] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-[var(--color-operations-border)] disabled:hover:text-slate-200"
                          disabled={isActionDisabled?.(row) === true}
                          onClick={() => onAction?.(row)}
                          type="button"
                        >
                          {row.action}
                          {isActionDisabled?.(row) !== true ? (
                            <ArrowUpRight aria-hidden size={14} />
                          ) : null}
                        </button>
                      ) : statusColumns.includes(index) ? (
                        <StatusChip label={cell} />
                      ) : (
                        <span
                          className={
                            index === 0
                              ? "whitespace-nowrap font-bold text-white"
                              : "text-slate-300"
                          }
                        >
                          {cell}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!isLoading && loadMore?.canLoadMore ? (
        <div className="flex justify-center border-t border-[var(--color-operations-border)] bg-[#061927] p-3">
          <button
            className="h-9 rounded-md border border-[var(--color-operations-border)] px-4 text-sm font-bold text-slate-200 transition hover:border-[var(--color-brand)] hover:text-[var(--color-brand)] disabled:opacity-60"
            disabled={loadMore.isLoadingMore}
            onClick={loadMore.onLoadMore}
            type="button"
          >
            {loadMore.isLoadingMore ? "Loading…" : "Load more"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Adapts Convex `usePaginatedQuery` state to the table's load-more footer. */
export function loadMoreFrom(
  paginated: { status: string; loadMore: (numItems: number) => void },
  pageSize = 25,
): LoadMoreState {
  return {
    canLoadMore:
      paginated.status === "CanLoadMore" || paginated.status === "LoadingMore",
    isLoadingMore: paginated.status === "LoadingMore",
    onLoadMore: () => paginated.loadMore(pageSize),
  };
}
