import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GestionarEspecialidadesUseCase } from '../../../src/modules/appointments/application/use-cases/gestionar-especialidades.usecase';
import type { DisponibilidadRepository, SpecialtyData } from '../../../src/modules/appointments/application/ports/disponibilidad.repository';

describe('GestionarEspecialidadesUseCase', () => {
  let useCase: GestionarEspecialidadesUseCase;
  let especialidadesDb: Map<string, SpecialtyData>;
  const auditMock = { append: vi.fn().mockResolvedValue(undefined) };

  const fakeRepo: Partial<DisponibilidadRepository> = {
    async findSpecialtyByCode(code: string) {
      for (const esp of especialidadesDb.values()) {
        if (esp.code.toUpperCase() === code.toUpperCase()) return esp;
      }
      return null;
    },
    async findSpecialtyById(id: string) {
      return especialidadesDb.get(id) ?? null;
    },
    async listSpecialties(onlyActive = true) {
      const list = Array.from(especialidadesDb.values());
      return onlyActive ? list.filter((e) => e.active) : list;
    },
    async createSpecialty(data) {
      especialidadesDb.set(data.id, {
        id: data.id,
        code: data.code,
        name: data.name,
        description: data.description,
        active: data.active,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    },
    async updateSpecialty(id, datos) {
      const actual = especialidadesDb.get(id);
      if (actual) {
        if (datos.name !== undefined) actual.name = datos.name;
        if (datos.description !== undefined) actual.description = datos.description;
        if (datos.active !== undefined) actual.active = datos.active;
        actual.updatedAt = new Date();
        especialidadesDb.set(id, actual);
      }
    },
  };

  beforeEach(() => {
    especialidadesDb = new Map();
    vi.clearAllMocks();
    useCase = new GestionarEspecialidadesUseCase(
      fakeRepo as DisponibilidadRepository,
      auditMock,
    );
  });

  it('debe registrar una especialidad nueva correctamente y emitir auditoría', async () => {
    const res = await useCase.crear(
      {
        code: 'CARD',
        name: 'Cardiología',
        description: 'Enfermedades cardiovasculares',
      },
      'admin-uuid-1',
    );

    expect(res.id).toBeDefined();
    expect(res.code).toBe('CARD');
    expect(res.name).toBe('Cardiología');
    expect(res.active).toBe(true);
    expect(auditMock.append).toHaveBeenCalledWith(
      expect.objectContaining({
        tipoEvento: 'SPECIALTY_CREATED',
        recursoTipo: 'APPOINTMENT',
      }),
    );
  });

  it('debe rechazar registro con código de especialidad duplicado (409 Conflict)', async () => {
    await useCase.crear(
      { code: 'PED', name: 'Pediatría', description: 'Atención a niños y adolescentes' },
      'admin-uuid-1',
    );

    await expect(
      useCase.crear(
        { code: 'PED', name: 'Pediatría General', description: 'Otra descripción' },
        'admin-uuid-1',
      ),
    ).rejects.toThrow('Ya existe una especialidad registrada con el código "PED"');
  });

  it('debe actualizar una especialidad existente e inactivarla', async () => {
    const creada = await useCase.crear(
      { code: 'GIN', name: 'Ginecología', description: 'Salud de la mujer' },
      'admin-uuid-1',
    );

    const actualizada = await useCase.actualizar(
      creada.id,
      { active: false, description: 'Ginecología y Obstetricia' },
      'admin-uuid-1',
    );

    expect(actualizada.active).toBe(false);
    expect(actualizada.description).toBe('Ginecología y Obstetricia');

    const listaActivas = await useCase.listar(true);
    expect(listaActivas.some((e) => e.id === creada.id)).toBe(false);

    const listaTodas = await useCase.listar(false);
    expect(listaTodas.some((e) => e.id === creada.id)).toBe(true);
  });
});
