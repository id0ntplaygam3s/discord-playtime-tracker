import { ReactNode } from 'react';

export interface DataTableColumn<Row> {
  key: string;
  header: ReactNode;
  align?: 'left' | 'right';
  sortable?: boolean;
  render?: (row: Row, index: number) => ReactNode;
}

interface DataTableProps<Row> {
  columns: Array<DataTableColumn<Row>>;
  rows: Row[];
  rowKey: (row: Row) => string | number;
  sortKey?: string | null;
  sortDir?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  onRowClick?: (row: Row) => void;
  isSelected?: (row: Row) => boolean;
  loading?: boolean;
  emptyMessage?: string;
  caption?: string;
}

export default function DataTable<Row>({
  columns,
  rows,
  rowKey,
  sortKey,
  sortDir,
  onSort,
  onRowClick,
  isSelected,
  loading = false,
  emptyMessage = 'No rows.',
  caption,
}: DataTableProps<Row>) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((col) => {
              const isSorted = sortKey === col.key;
              const ariaSort = isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined;
              return (
                <th key={col.key} className={col.align === 'right' ? 'num' : undefined} aria-sort={ariaSort}>
                  {col.sortable && onSort ? (
                    <button type="button" onClick={() => onSort(col.key)}>
                      {col.header}
                      <span aria-hidden="true">{isSorted ? (sortDir === 'asc' ? '▲' : '▼') : '↕'}</span>
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {loading && rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="subtle">
                Loading…
              </td>
            </tr>
          )}
          {!loading && rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="subtle">
                {emptyMessage}
              </td>
            </tr>
          )}
          {rows.map((row, index) => (
            <tr
              key={rowKey(row)}
              className={isSelected?.(row) ? 'is-selected' : undefined}
              {...(onRowClick
                ? {
                    onClick: () => onRowClick(row),
                    style: { cursor: 'pointer' },
                  }
                : {})}
            >
              {columns.map((col) => (
                <td key={col.key} className={col.align === 'right' ? 'num' : undefined}>
                  {col.render ? col.render(row, index) : String((row as Record<string, unknown>)[col.key] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
