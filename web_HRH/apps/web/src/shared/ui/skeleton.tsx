export interface SkeletonProps {
  width?: string;
  height?: string;
  label?: string;
}

export function Skeleton({ width = '100%', height = '1rem', label }: SkeletonProps): React.JSX.Element {
  return (
    <div
      className="skeleton"
      style={{ width, height }}
      role="status"
      aria-label={label ?? 'Cargando contenido'}
    />
  );
}
