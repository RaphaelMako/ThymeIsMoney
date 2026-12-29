/**
 * Table chrome — widths, header styling, row rules, the empty state and the
 * horizontal scroll container. Cells stay with the caller: every table in
 * Thyme renders something different inside them (inputs, rings, nested
 * names), and a component that tried to own that would need a new prop for
 * each one.
 *
 * So this owns the frame, `columns[].cell` owns the contents.
 */

export type Column<Row> = {
  /** Identity for React, and nothing else. */
  key: string;
  header: React.ReactNode;
  /** Share of the table width, e.g. `"32%"`. Give every column one, or none. */
  width?: string;
  align?: "left" | "right";
  cell: (row: Row, index: number) => React.ReactNode;
};

export default function DataTable<Row>({
  columns,
  rows,
  rowKey,
  empty,
  stickyHeader = false,
  rowClassName,
}: {
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row, index: number) => string;
  /** Shown in place of the body when there are no rows. */
  empty?: React.ReactNode;
  /** For tables inside their own scroll area, like the modal's transaction list. */
  stickyHeader?: boolean;
  rowClassName?: (row: Row, index: number) => string;
}) {
  const fixed = columns.some((c) => c.width);

  return (
    <div className="overflow-x-auto">
      <table className={`w-full text-sm ${fixed ? "table-fixed" : ""}`}>
        {fixed && (
          <colgroup>
            {columns.map((c) => (
              <col key={c.key} style={c.width ? { width: c.width } : undefined} />
            ))}
          </colgroup>
        )}
        <thead className={stickyHeader ? "sticky top-0 bg-surface" : undefined}>
          <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
            {columns.map((c) => (
              <th
                key={c.key}
                className={`py-2 pr-3 font-medium ${c.align === "right" ? "text-right" : ""}`}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && empty !== undefined && (
            <tr>
              <td colSpan={columns.length} className="py-4 text-sm text-zinc-400">
                {empty}
              </td>
            </tr>
          )}
          {rows.map((row, i) => (
            <tr
              key={rowKey(row, i)}
              className={`border-b border-zinc-100 last:border-0 ${rowClassName?.(row, i) ?? ""}`}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={`py-2 pr-3 ${c.align === "right" ? "text-right" : ""}`}
                >
                  {c.cell(row, i)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
