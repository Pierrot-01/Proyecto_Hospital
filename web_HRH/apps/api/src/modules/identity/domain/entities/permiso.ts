export type AlcancePermiso = 'GLOBAL' | 'SELF' | 'REPRESENTED' | 'ASSIGNED' | 'SCOPED';

export interface PermisoProps {
  codigo: string;
  recurso: string;
  accion: string;
  alcance: AlcancePermiso;
  descripcion: string;
}

export class Permiso {
  constructor(private readonly props: PermisoProps) {}

  get codigo(): string {
    return this.props.codigo;
  }
  get recurso(): string {
    return this.props.recurso;
  }
  get accion(): string {
    return this.props.accion;
  }
  get alcance(): AlcancePermiso {
    return this.props.alcance;
  }
  get descripcion(): string {
    return this.props.descripcion;
  }

  static crearCodigo(recurso: string, accion: string, alcance: string): string {
    return `${recurso}:${accion}:${alcance}`;
  }
}
