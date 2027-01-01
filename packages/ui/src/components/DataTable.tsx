import type { ReactNode } from 'react';
import { cn } from '../lib/cn.js';

export interface SpecColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  className?: string;
}

export function DataTable<T>({
  columns,
  rows,
  keyExtractor,
  className,
}: {
  columns: readonly SpecColumn<T>[];
  rows: readonly T[];
  keyExtractor: (row: T, index: number) => string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'overflow-x-auto rounded-2xl border border-jd-border bg-white shadow-card',
        className,
      )}
    >
      <table className="min-w-full divide-y divide-jd-border text-left text-sm">
        <thead className="bg-jd-ice/90 text-jd-deep">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={cn(
                  'px-5 py-3.5 text-[11px] font-bold tracking-[0.14em] uppercase',
                  col.className,
                )}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-jd-border/70 bg-white">
          {rows.map((row, idx) => (
            <tr
              key={keyExtractor(row, idx)}
              className="transition-colors even:bg-jd-ice/30 hover:bg-jd-ice/55"
            >
              {columns.map((col) => (
                <td key={col.key} className={cn('px-5 py-3.5 text-jd-ink', col.className)}>
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
