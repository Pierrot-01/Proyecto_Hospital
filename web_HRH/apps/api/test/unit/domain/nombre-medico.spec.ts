import { describe, expect, it } from 'vitest';
import { nombreVisibleMedico } from '../../../src/modules/appointments/domain/services/nombre-medico';

describe('nombreVisibleMedico', () => {
  it('antepone «Dr.» cuando el registro no lo trae', () => {
    expect(nombreVisibleMedico('Carlos', 'Quispe Huamán')).toBe('Dr. Carlos Quispe Huamán');
  });

  it('no repite el tratamiento si ya viene «Dr.» o «Dra.»', () => {
    expect(nombreVisibleMedico('Dr. Andrés', 'Rojas')).toBe('Dr. Andrés Rojas');
    expect(nombreVisibleMedico('Dra. Valeria', 'Pariona')).toBe('Dra. Valeria Pariona');
    expect(nombreVisibleMedico('dra.  Ana', ' Soto ')).toBe('dra. Ana Soto');
  });
});
