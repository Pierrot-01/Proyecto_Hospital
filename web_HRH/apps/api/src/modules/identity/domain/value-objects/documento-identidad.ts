export type TipoDocumento = 'DNI' | 'CE' | 'PASAPORTE';

const PATTERN = /^[A-Za-z0-9]{6,20}$/;

export class DocumentoIdentidad {
  private constructor(
    private readonly tipo: TipoDocumento,
    private readonly numero: string,
  ) {}

  static crear(tipo: string, numero: string): DocumentoIdentidad {
    if (!['DNI', 'CE', 'PASAPORTE'].includes(tipo)) {
      throw new Error('Tipo de documento inválido.');
    }
    if (!PATTERN.test(numero)) {
      throw new Error('El documento debe tener entre 6 y 20 caracteres alfanuméricos.');
    }
    return new DocumentoIdentidad(tipo as TipoDocumento, numero.toUpperCase());
  }

  get tipoDocumento(): TipoDocumento {
    return this.tipo;
  }

  get numeroDocumento(): string {
    return this.numero;
  }

  equals(other: DocumentoIdentidad): boolean {
    return this.tipo === other.tipo && this.numero === other.numero;
  }

  toString(): string {
    return `${this.tipo}:${this.numero}`;
  }
}
