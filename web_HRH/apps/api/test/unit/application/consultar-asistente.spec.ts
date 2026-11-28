import { describe, expect, it, vi } from 'vitest';
import { ConsultarAsistenteUseCase } from '../../../src/modules/rag/application/use-cases/consultar-asistente.usecase';
import type { ConsultarProximasCitasAsistenteUseCase } from '../../../src/modules/rag/application/use-cases/consultar-proximas-citas-asistente.usecase';
import type {
  DocumentoGuia,
  KnowledgeBaseRepository,
} from '../../../src/modules/rag/application/ports/knowledge-base.repository';

describe('ConsultarAsistenteUseCase', () => {
  const guiasMock: DocumentoGuia[] = [
    {
      id: 'g-1',
      category: 'PREPARACION_EXAMEN',
      title: 'Preparación para Perfil Lipídico',
      content:
        'Para el análisis de Perfil Lipídico se requiere un ayuno estricto de 10 a 12 horas continuas.',
      keywords: ['perfil', 'lipidico', 'ayuno', 'colesterol'],
      score: 0.9,
    },
    {
      id: 'g-2',
      category: 'PREPARACION_EXAMEN',
      title: 'Preparación para Ecografía Abdominal',
      content:
        'Para ecografía abdominal completa se exige ayuno de 6 a 8 horas y vejiga llena.',
      keywords: ['ecografia', 'abdominal', 'vejiga', 'ayuno'],
      score: 0.85,
    },
  ];

  const fakeKbRepo: KnowledgeBaseRepository = {
    async searchVector() {
      return [];
    },
    async searchDegradedKeyword() {
      return [];
    },
    async search(query: string) {
      const q = query
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      if (q.includes('lipid') || q.includes('colesterol')) {
        return [guiasMock[0]!];
      }
      if (q.includes('ecograf')) {
        return [guiasMock[1]!];
      }
      return [];
    },
    async save() {},
  };

  const fakeCitasUseCase = {
    ejecutar: vi.fn().mockImplementation(async (actorUserId?: string) => {
      if (!actorUserId) {
        return {
          requiereAutenticacion: true,
          mensaje:
            'Para consultar información sobre sus citas médicas programadas, debe iniciar sesión previamente con su documento de identidad y contraseña por motivos de confidencialidad y protección de datos de salud (Ley N° 29733).',
          citas: [],
        };
      }
      return {
        requiereAutenticacion: false,
        mensaje:
          'Estimado(a) paciente, tiene programada(s) la(s) siguiente(s) cita(s) en el hospital:\n\n• Cita CITA-001: Cardiología con Dr. Jhony Mendoza en Consultorio 101. Fecha: viernes, 21 de noviembre de 2026.',
        citas: [
          {
            codigo: 'CITA-001',
            especialidad: 'Cardiología',
            medico: 'Dr. Jhony Mendoza',
            consultorio: 'Consultorio 101',
            fechaHoraTexto: 'viernes, 21 de noviembre de 2026',
          },
        ],
      };
    }),
  } as unknown as ConsultarProximasCitasAsistenteUseCase;

  const useCase = new ConsultarAsistenteUseCase(fakeKbRepo, fakeCitasUseCase);

  it('debe responder con las indicaciones de ayuno para perfil lipídico e incluir fuentes y descargo', async () => {
    const res = await useCase.ejecutar({
      query: '¿Cuántas horas de ayuno necesito para mi perfil lipídico?',
    });

    expect(res.answer).toContain('ayuno estricto de 10 a 12 horas');
    expect(res.sources.length).toBeGreaterThan(0);
    expect(res.sources[0]?.title).toBe('Preparación para Perfil Lipídico');
    expect(res.disclaimer).toContain('Aviso Institucional');
    expect(res.isEmergencyAlert).toBe(false);
  });

  it('debe responder con las indicaciones para ecografía abdominal y vejiga llena', async () => {
    const res = await useCase.ejecutar({
      query: 'Cómo me preparo para mi ecografía abdominal',
    });

    expect(res.answer).toContain('ayuno de 6 a 8 horas');
    expect(res.answer).toContain('vejiga llena');
    expect(res.sources[0]?.title).toBe('Preparación para Ecografía Abdominal');
  });

  it('debe interceptar consultas de fármacos y rechazar la prescripción', async () => {
    const res = await useCase.ejecutar({
      query: '¿Qué antibiótico debo tomar para la infección?',
    });

    expect(res.answer).toContain('no puede prescribir medicamentos');
    expect(res.sources.length).toBe(0);
    expect(res.isEmergencyAlert).toBe(false);
    expect(res.disclaimer).toBeDefined();
  });

  it('debe emitir alerta prioritaria de emergencia ante dolor en el pecho opresivo', async () => {
    const res = await useCase.ejecutar({
      query: 'Tengo dolor en el pecho opresivo y me falta el aire',
    });

    expect(res.isEmergencyAlert).toBe(true);
    expect(res.emergencyNotice).toContain('¡ALERTA MÉDICA PRIORITARIA!');
    expect(res.answer).toContain('Servicio de Emergencia');
    expect(res.sources.length).toBe(0);
  });

  it('debe sugerir especialidad de Cardiología cuando se consultan síntomas cardíacos', async () => {
    const res = await useCase.ejecutar({
      query: 'Tengo palpitaciones rápidas en el corazón',
    });

    expect(res.suggestedSpecialty).toBeDefined();
    expect(res.suggestedSpecialty?.specialtyName).toBe('Cardiología');
    expect(res.suggestedSpecialty?.actionUrl).toContain('Cardiolog');
  });

  it('debe solicitar autenticación previa (Ley N° 29733) si un usuario anónimo consulta por sus citas', async () => {
    const res = await useCase.ejecutar({
      query: '¿Cuándo es mi próxima cita médica?',
    });

    expect(res.answer).toContain('iniciar sesión previamente');
    expect(res.answer).toContain('Ley N° 29733');
    expect(res.sources.length).toBe(0);
    expect(res.disclaimer).toBeDefined();
  });

  it('debe responder con las citas del paciente si el usuario está autenticado', async () => {
    const res = await useCase.ejecutar(
      {
        query: '¿Cuándo es mi cita?',
      },
      'user-paciente-123',
    );

    expect(res.answer).toContain('CITA-001');
    expect(res.answer).toContain('Cardiología');
    expect(res.answer).toContain('Dr. Jhony Mendoza');
    expect(res.disclaimer).toBeDefined();
  });

  it('debe devolver respuesta orientativa y honesta ante consultas sin coincidencias', async () => {
    const res = await useCase.ejecutar({
      query: 'Pregunta sobre trámite administrativo desconocido',
    });

    expect(res.answer).toContain('No encontramos indicaciones específicas');
    expect(res.answer).toContain('ventanillas de Admisión');
    expect(res.disclaimer).toBeDefined();
  });
});
