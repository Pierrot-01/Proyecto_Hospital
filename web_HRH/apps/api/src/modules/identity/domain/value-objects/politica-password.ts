import zxcvbn from 'zxcvbn';

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;
export const PASSWORD_MIN_SCORE = 3;

export interface ResultadoPoliticaPassword {
  valida: boolean;
  motivos: string[];
}

export class PoliticaPassword {
  validar(password: string): ResultadoPoliticaPassword {
    const motivos: string[] = [];

    if (password.length < PASSWORD_MIN_LENGTH) {
      motivos.push(`La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`);
    }
    if (password.length > PASSWORD_MAX_LENGTH) {
      motivos.push(`La contraseña no puede superar los ${PASSWORD_MAX_LENGTH} caracteres.`);
    }
    if (password.trim().length === 0) {
      motivos.push('La contraseña no puede ser solo espacios.');
    }

    const strength = zxcvbn(password);
    if (password.length >= PASSWORD_MIN_LENGTH && strength.score < PASSWORD_MIN_SCORE) {
      motivos.push('La contraseña es demasiado común o predecible.');
    }

    return { valida: motivos.length === 0, motivos };
  }

  exigirValida(password: string): void {
    const resultado = this.validar(password);
    if (!resultado.valida) {
      throw new Error(resultado.motivos.join(' '));
    }
  }
}
