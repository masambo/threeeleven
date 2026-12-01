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
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {columns.map((column) => (
                <th className="whitespace-nowrap px-4 py-3 font-semibold" key={column}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading
              ? Array.from({ length: 5 }).map((_, rowIndex) => (
                  <tr className="border-t border-slate-100" key={`loading-${rowIndex}`}>
                    {columns.map((column) => (
                      <td className="px-4 py-3" key={`${column}-${rowIndex}`}>
                        <span className="block h-4 w-full max-w-28 animate-pulse rounded bg-slate-200" />
                      </td>
                    ))}
                  </tr>
                ))
              : null}
            {!isLoading && rows.length === 0 ? (
              <tr className="border-t border-slate-100">
                <td
                  className="px-4 py-8 text-center text-sm text-slate-500"
                  colSpan={columns.length}
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : null}
            {!isLoading &&
              rows.map((row) => (
                <tr
                  className="border-t border-slate-100 transition hover:bg-slate-50"
                  key={row.id}
                >
                  {row.cells.map((cell, index) => (
                    <td className="px-4 py-3" key={`${row.id}-${index}`}>
                      {index === actionIndex ? (
                        <button
                          className="inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:border-blue-400 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-slate-200 disabled:hover:text-slate-700"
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
                              ? "whitespace-nowrap font-semibold text-slate-900"
                              : "text-slate-600"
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
        <div className="flex justify-center border-t border-slate-100 bg-slate-50 p-3">
          <button
            className="h-9 rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-blue-400 hover:text-blue-600 disabled:opacity-60"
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
