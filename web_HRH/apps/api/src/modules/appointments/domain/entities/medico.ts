export interface MedicoProps {
  id: string;
  userId: string;
  specialtyId: string;
  cmpNumber: string;
  rneNumber?: string | null;
  active: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export class Medico {
  private props: MedicoProps;

  constructor(props: MedicoProps) {
    if (!props.userId) {
      throw new Error('El ID de usuario es obligatorio para vincular a un médico.');
    }
    if (!props.specialtyId) {
      throw new Error('La especialidad es obligatoria.');
    }
    if (!props.cmpNumber || props.cmpNumber.trim().length < 4) {
      throw new Error('El CMP debe tener al menos 4 caracteres.');
    }

    this.props = {
      ...props,
      cmpNumber: props.cmpNumber.trim().toUpperCase(),
      rneNumber: props.rneNumber?.trim() || null,
      createdAt: props.createdAt ?? new Date(),
      updatedAt: props.updatedAt ?? new Date(),
    };
  }

  get id(): string {
    return this.props.id;
  }

  get userId(): string {
    return this.props.userId;
  }

  get specialtyId(): string {
    return this.props.specialtyId;
  }

  get cmpNumber(): string {
    return this.props.cmpNumber;
  }

  get rneNumber(): string | null | undefined {
    return this.props.rneNumber;
  }

  get active(): boolean {
    return this.props.active;
  }

  public desactivar(): void {
    this.props.active = false;
    this.props.updatedAt = new Date();
  }

  public activar(): void {
    this.props.active = true;
    this.props.updatedAt = new Date();
  }

  public toJSON(): MedicoProps {
    return { ...this.props };
  }
}
