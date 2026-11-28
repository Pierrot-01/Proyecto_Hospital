export interface EspecialidadProps {
  id: string;
  code: string;
  name: string;
  description: string;
  active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export class Especialidad {
  private props: EspecialidadProps;

  constructor(props: EspecialidadProps) {
    if (!props.code || props.code.trim().length < 2) {
      throw new Error('El código de especialidad debe tener al menos 2 caracteres.');
    }
    if (!props.name || props.name.trim().length < 3) {
      throw new Error('El nombre de especialidad debe tener al menos 3 caracteres.');
    }
    if (!props.description || props.description.trim().length < 5) {
      throw new Error('La descripción debe tener al menos 5 caracteres.');
    }

    this.props = {
      ...props,
      code: props.code.trim().toUpperCase(),
      name: props.name.trim(),
      description: props.description.trim(),
      createdAt: props.createdAt ?? new Date(),
      updatedAt: props.updatedAt ?? new Date(),
    };
  }

  get id(): string {
    return this.props.id;
  }

  get code(): string {
    return this.props.code;
  }

  get name(): string {
    return this.props.name;
  }

  get description(): string {
    return this.props.description;
  }

  get active(): boolean {
    return this.props.active;
  }

  get createdAt(): Date | undefined {
    return this.props.createdAt;
  }

  get updatedAt(): Date | undefined {
    return this.props.updatedAt;
  }

  public desactivar(): void {
    this.props.active = false;
    this.props.updatedAt = new Date();
  }

  public activar(): void {
    this.props.active = true;
    this.props.updatedAt = new Date();
  }

  public actualizar(datos: { name?: string; description?: string; active?: boolean }): void {
    if (datos.name !== undefined) {
      if (datos.name.trim().length < 3) {
        throw new Error('El nombre debe tener al menos 3 caracteres.');
      }
      this.props.name = datos.name.trim();
    }
    if (datos.description !== undefined) {
      if (datos.description.trim().length < 5) {
        throw new Error('La descripción debe tener al menos 5 caracteres.');
      }
      this.props.description = datos.description.trim();
    }
    if (datos.active !== undefined) {
      this.props.active = datos.active;
    }
    this.props.updatedAt = new Date();
  }

  public toJSON(): EspecialidadProps {
    return { ...this.props };
  }
}
