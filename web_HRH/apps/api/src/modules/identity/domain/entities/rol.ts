export const ROLE_CODES = [
  'PACIENTE',
  'REPRESENTANTE',
  'AGENTE_ADMISION',
  'LABORATORIO',
  'IMAGENES',
  'VALIDADOR',
  'MEDICO',
  'ADMINISTRADOR',
  'AUDITOR',
] as const;

export type RolCode = (typeof ROLE_CODES)[number];

export interface RolProps {
  codigo: RolCode;
  nombre: string;
  descripcion: string;
  esSistema: boolean;
}

export class Rol {
  constructor(private readonly props: RolProps) {}

  get codigo(): RolCode {
    return this.props.codigo;
  }
  get nombre(): string {
    return this.props.nombre;
  }
  get descripcion(): string {
    return this.props.descripcion;
  }
  get esSistema(): boolean {
    return this.props.esSistema;
  }

  static esRolValido(value: string): value is RolCode {
    return (ROLE_CODES as readonly string[]).includes(value);
  }
}
