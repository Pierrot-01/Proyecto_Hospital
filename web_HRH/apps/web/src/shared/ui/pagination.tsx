import { Button } from './button';

export interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
}: PaginationProps): React.JSX.Element {
  const totalPaginas = Math.max(1, Math.ceil(total / pageSize));

  return (
    <nav className="pagination" aria-label="Paginación">
      <span className="muted small">
        Página {page} de {totalPaginas} · {total} registros
      </span>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => onPageChange(page - 1)}
        disabled={page <= 1}
      >
        Anterior
      </Button>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => onPageChange(page + 1)}
        disabled={page >= totalPaginas}
      >
        Siguiente
      </Button>
    </nav>
  );
}
