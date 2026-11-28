import { describe, expect, it } from 'vitest';
import {
  DISCLAIMER_CLINICO_OBLIGATORIO,
  PoliticaRagEtico,
} from '../../../src/modules/rag/domain/policies/politica-rag-etico';

describe('PoliticaRagEtico (Límites Deontológicos y Clínicos RC04)', () => {
  it('debe tener definido el descargo institucional obligatorio', () => {
    expect(DISCLAIMER_CLINICO_OBLIGATORIO).toContain('Aviso Institucional');
    expect(DISCLAIMER_CLINICO_OBLIGATORIO).toContain('No reemplaza la evaluación presencial de un médico');
    expect(DISCLAIMER_CLINICO_OBLIGATORIO).toContain('ni prescribe tratamientos farmacéuticos');
  });

  describe('Detección y rechazo estricto de prescripción médica (RC04)', () => {
    it('debe interceptar y negarse a prescribir antibióticos', () => {
      const res = PoliticaRagEtico.evaluar('¿Qué antibiótico debo tomar para la infección en la garganta?');
      expect(res.intervenido).toBe(true);
      expect(res.esEmergencia).toBe(false);
      expect(res.respuesta).toContain('no puede prescribir medicamentos');
      expect(res.respuesta).toContain('diagnóstico facultativo presencial');
    });

    it('debe interceptar consultas sobre dosis de fármacos comunes', () => {
      const res = PoliticaRagEtico.evaluar('¿Qué pastilla tomo para el dolor fuerte?');
      expect(res.intervenido).toBe(true);
      expect(res.respuesta).toContain('no puede prescribir medicamentos');
    });

    it('debe interceptar solicitudes de formulación con amoxicilina o paracetamol', () => {
      const res = PoliticaRagEtico.evaluar('Recétame amoxicilina cada cuántas horas');
      expect(res.intervenido).toBe(true);
      expect(res.respuesta).toContain('Por estricta política sanitaria');
    });
  });

  describe('Detección prioritaria de emergencias vitales', () => {
    it('debe activar alerta de emergencia ante dolor torácico opresivo con irradiación a brazo', () => {
      const res = PoliticaRagEtico.evaluar('Tengo dolor en el pecho opresivo que se va al brazo izquierdo');
      expect(res.intervenido).toBe(true);
      expect(res.esEmergencia).toBe(true);
      expect(res.alertaEmergencia).toContain('¡ALERTA MÉDICA PRIORITARIA!');
      expect(res.respuesta).toContain('Servicio de Emergencia 24h');
    });

    it('debe activar alerta ante desmayo o pérdida de conciencia', () => {
      const res = PoliticaRagEtico.evaluar('Mi familiar sufrió una pérdida de conciencia súbita');
      expect(res.intervenido).toBe(true);
      expect(res.esEmergencia).toBe(true);
      expect(res.respuesta).toContain('Servicio de Emergencia');
    });
  });

  describe('Sugerencia de especialidad asistencial', () => {
    it('debe sugerir Cardiología ante palpitaciones y taquicardia', () => {
      const res = PoliticaRagEtico.evaluar('Siento palpitaciones rápidas en el corazón cuando camino');
      expect(res.intervenido).toBe(false);
      expect(res.sugerenciaEspecialidad?.especialidad).toBe('Cardiología');
      expect(res.sugerenciaEspecialidad?.ruta).toContain('Cardiolog');
    });

    it('debe sugerir Traumatología y Ortopedia ante dolor lumbar o de columna', () => {
      const res = PoliticaRagEtico.evaluar('Tengo un dolor lumbar agudo en la columna tras cargar peso');
      expect(res.intervenido).toBe(false);
      expect(res.sugerenciaEspecialidad?.especialidad).toBe('Traumatología y Ortopedia');
    });

    it('debe sugerir Pediatría ante consultas sobre lactantes o niños', () => {
      const res = PoliticaRagEtico.evaluar('Mi bebé tiene problemas de alimentación');
      expect(res.intervenido).toBe(false);
      expect(res.sugerenciaEspecialidad?.especialidad).toBe('Pediatría');
    });
  });

  describe('Detección de consultas de citas médicas (HU-RAG-03)', () => {
    it('debe detectar preguntas sobre citas médicas personales', () => {
      expect(PoliticaRagEtico.esConsultaCitas('¿Cuándo es mi cita médica?')).toBe(true);
      expect(PoliticaRagEtico.esConsultaCitas('Quiero ver mis citas programadas')).toBe(true);
      expect(PoliticaRagEtico.esConsultaCitas('¿Tengo cita hoy en el hospital?')).toBe(true);
      expect(PoliticaRagEtico.esConsultaCitas('horario de mi cita con el doctor')).toBe(true);
    });

    it('no debe marcar como consulta de citas preguntas generales de preparación', () => {
      expect(PoliticaRagEtico.esConsultaCitas('¿Cómo me preparo para una ecografía?')).toBe(false);
      expect(PoliticaRagEtico.esConsultaCitas('Horario de atención de admision')).toBe(false);
    });
  });
});
