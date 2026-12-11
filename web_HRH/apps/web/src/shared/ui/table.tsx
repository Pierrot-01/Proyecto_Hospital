import type { ReactNode } from 'react';
import { EmptyState } from './empty-state';

export interface Column<T> {
  key: string;
  header: string;
  render: (item: T) => ReactNode;
}

export interface TableProps<T> {
  columns: Array<Column<T>>;
  items: T[];
  getKey: (item: T) => string;
  caption?: string;
  emptyMessage?: string;
}

export function Table<T>({
  columns,
  items,
  getKey,
  caption,
  emptyMessage = 'No hay registros para mostrar.',
}: TableProps<T>): React.JSX.Element {
  if (items.length === 0) {
    return <EmptyState title="Sin resultados" description={emptyMessage} />;
  }

  return (
    <div className="table-wrap">
      <table className="table table--apilable">
        {caption !== undefined ? <caption>{caption}</caption> : null}
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={getKey(item)}>
              {columns.map((column) => (
                <td key={column.key} data-label={column.header}>
                  {column.render(item)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
