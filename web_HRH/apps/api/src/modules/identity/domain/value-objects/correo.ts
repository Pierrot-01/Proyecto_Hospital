const PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class Correo {
  private constructor(private readonly valor: string) {}

  static crear(valor: string): Correo {
    const normalized = valor.trim().toLowerCase();
    if (normalized.length > 254 || !PATTERN.test(normalized)) {
      throw new Error('Correo electrónico inválido.');
    }
    return new Correo(normalized);
  }

  get direccion(): string {
    return this.valor;
  }

  equals(other: Correo): boolean {
    return this.valor === other.valor;
  }

  toString(): string {
    return this.valor;
  }
}
