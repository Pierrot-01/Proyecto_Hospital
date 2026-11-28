import { describe, expect, it } from 'vitest';
import {
  ChangePasswordRequestSchema,
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  ResetPasswordRequestSchema,
} from '../auth.schemas';

describe('Contratos de autenticación', () => {
  it('acepta un inicio de sesión válido', () => {
    const resultado = LoginRequestSchema.safeParse({
      documentType: 'DNI',
      documentNumber: '12345678',
      password: 'Ab3$xyZ9!qR2',
    });

    expect(resultado.success).toBe(true);
  });

  it('rechaza un tipo de documento desconocido y un documento corto', () => {
    expect(
      LoginRequestSchema.safeParse({
        documentType: 'RUC',
        documentNumber: '123',
        password: 'Ab3$xyZ9!qR2',
      }).success,
    ).toBe(false);
  });

  it('rechaza contraseñas menores a 12 caracteres', () => {
    expect(
      LoginRequestSchema.safeParse({
        documentType: 'DNI',
        documentNumber: '12345678',
        password: 'corta',
      }).success,
    ).toBe(false);
  });

  it('valida la solicitud de recuperación sin filtrar datos de la cuenta', () => {
    expect(
      ForgotPasswordRequestSchema.safeParse({
        documentType: 'CE',
        documentNumber: 'AB123456',
      }).success,
    ).toBe(true);

    expect(
      ForgotPasswordRequestSchema.safeParse({
        documentType: 'CE',
        documentNumber: 'AB',
      }).success,
    ).toBe(false);
  });

  it('exige un token de restablecimiento de al menos 32 caracteres', () => {
    expect(
      ResetPasswordRequestSchema.safeParse({
        token: 'a'.repeat(31),
        newPassword: 'Ab3$xyZ9!qR2',
      }).success,
    ).toBe(false);

    expect(
      ResetPasswordRequestSchema.safeParse({
        token: 'a'.repeat(32),
        newPassword: 'Ab3$xyZ9!qR2',
      }).success,
    ).toBe(true);
  });

  it('valida el cambio de contraseña con la contraseña actual y la nueva', () => {
    expect(
      ChangePasswordRequestSchema.safeParse({
        currentPassword: 'Ab3$xyZ9!qR2',
        newPassword: 'Zx9!qR2Ab3$K',
      }).success,
    ).toBe(true);

    expect(
      ChangePasswordRequestSchema.safeParse({
        currentPassword: 'Ab3$xyZ9!qR2',
        newPassword: '1234',
      }).success,
    ).toBe(false);
  });
});
