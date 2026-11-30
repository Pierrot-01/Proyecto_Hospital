import { RegisterPatientAtDeskRequestSchema, SelfRegisterRequestSchema } from '@hhrh/contracts';
import { describe, expect, it } from 'vitest';

const valido = {
  documentType: 'DNI' as const,
  documentNumber: '72514836',
  documentIssueDate: '2021-03-10',
  firstName: 'Carmen Rosa',
  lastName: "Quispe D'Alessandro-Huamán",
  birthDate: '1988-04-12',
  email: 'Paciente@Example.com',
  phone: '987654321',
};

function errores(datos: unknown, schema = SelfRegisterRequestSchema): Record<string, string> {
  const r = schema.safeParse(datos);
  if (r.success) return {};
  return Object.fromEntries(r.error.issues.map((i) => [i.path.join('.'), i.message]));
}

describe('Reglas del registro de pacientes (spec 008)', () => {
  it('acepta datos válidos y normaliza el correo', () => {
    const r = SelfRegisterRequestSchema.parse(valido);
    expect(r.email).toBe('paciente@example.com');
  });

  it('exige DNI de exactamente 8 dígitos', () => {
    expect(errores({ ...valido, documentNumber: '725148361' }).documentNumber).toMatch(/8 dígitos/);
    expect(errores({ ...valido, documentNumber: '7251483A' }).documentNumber).toMatch(/8 dígitos/);
    expect(errores({ ...valido, documentNumber: '7251483' }).documentNumber).toMatch(/8 dígitos/);
  });

  it('valida carné de extranjería y pasaporte por su propio formato', () => {
    expect(errores({ ...valido, documentType: 'CE', documentNumber: '001234567' })).toEqual({});
    expect(errores({ ...valido, documentType: 'CE', documentNumber: '12345678' }).documentNumber).toMatch(/9 a 12/);
    expect(errores({ ...valido, documentType: 'PASAPORTE', documentNumber: 'ab1234567' })).toEqual({});
    expect(errores({ ...valido, documentType: 'PASAPORTE', documentNumber: 'A12345678901234' }).documentNumber).toBeDefined();
  });

  it('limita nombres a letras y a 50 caracteres', () => {
    expect(errores({ ...valido, firstName: 'Ana123' }).firstName).toMatch(/solo letras/);
    expect(errores({ ...valido, firstName: '<script>' }).firstName).toMatch(/solo letras/);
    expect(errores({ ...valido, lastName: 'A'.repeat(51) }).lastName).toMatch(/Máximo 50/);
    expect(errores({ ...valido, firstName: 'A' }).firstName).toMatch(/al menos 2/);
  });

  it('exige celular peruano de 9 dígitos', () => {
    expect(errores({ ...valido, phone: '12345' }).phone).toMatch(/9 dígitos/);
    expect(errores({ ...valido, phone: '9876543210' }).phone).toMatch(/9 dígitos/);
    expect(errores({ ...valido, phone: null })).toEqual({});
  });

  it('limita el correo a 100 caracteres', () => {
    expect(errores({ ...valido, email: `${'a'.repeat(95)}@x.com` }).email).toMatch(/Máximo 100/);
  });

  it('rechaza fechas futuras, de emisión anterior al nacimiento y menores de edad', () => {
    expect(errores({ ...valido, birthDate: '2999-01-01' }).birthDate).toMatch(/futuro/);
    expect(errores({ ...valido, documentIssueDate: '2999-01-01' }).documentIssueDate).toMatch(/futuro/);
    expect(errores({ ...valido, documentIssueDate: '1980-01-01' }).documentIssueDate).toMatch(/anterior/);
    const menor = `${new Date().getFullYear() - 10}-01-01`;
    expect(errores({ ...valido, birthDate: menor, documentIssueDate: menor }).birthDate).toMatch(/mayor de edad/);
  });

  it('en ventanilla sí admite menores de edad, con las mismas reglas de formato', () => {
    const menor = `${new Date().getFullYear() - 10}-01-01`;
    const desk = { documentType: 'DNI', documentNumber: '72514836', firstName: 'Lucía', lastName: 'Quispe', birthDate: menor };
    expect(errores(desk, RegisterPatientAtDeskRequestSchema)).toEqual({});
    expect(errores({ ...desk, documentNumber: '123' }, RegisterPatientAtDeskRequestSchema).documentNumber).toMatch(/8 dígitos/);
  });
});
