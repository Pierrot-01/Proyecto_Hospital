export const DISCLAIMER_CLINICO_OBLIGATORIO =
  'Aviso Institucional: Este asistente es exclusivamente orientativo y educativo. No reemplaza la evaluación presencial de un médico facultativo ni prescribe tratamientos farmacéuticos.';

export interface EvaluacionEticaResultado {
  intervenido: boolean;
  respuesta?: string;
  esEmergencia: boolean;
  alertaEmergencia?: string;
  sugerenciaEspecialidad?: {
    especialidad: string;
    ruta: string;
  };
}

export class PoliticaRagEtico {
  private static readonly PATRONES_CITAS = [
    /\b(mi\s+cita|mis\s+citas|pr[oó]ximas?\s+citas?|cu[aá]ndo\s+es\s+mi\s+cita|tengo\s+citas?|consultar\s+citas?|horario\s+de\s+mi\s+cita)\b/i,
  ];

  private static readonly PATRONES_FARMACOS = [
    /\b(antibi[oó]tico|amoxicilina|azitromicina|ciprofloxacino|penicilina)\b/i,
    /\b(ibuprofeno|paracetamol|naproxeno|diclofenaco|tramadol|ketorolaco)\b/i,
    /\b(qu[eé]\s+(pastilla|medicamento|medicina|jarabe|dosis|f[aá]rmaco)\s+(debo|puedo|tomo|tomar))\b/i,
    /\b(rec[eé]tame|prescr[ií]beme|qu[eé]\s+tomar\s+para)\b/i,
  ];

  private static readonly PATRONES_EMERGENCIA = [
    /\b(dolor\s+(en\s+el\s+pecho|tor[aá]cico|opresivo)|brazo\s+izquierdo)\b/i,
    /\b(p[eé]rdida\s+de\s+conciencia|desmayo|convulsi[oó]n|convulsionando)\b/i,
    /\b(hemorragia\s+profusa|sangrado\s+incontrolable|v[oó]mito\s+con\s+sangre)\b/i,
    /\b(dificultad\s+para\s+respirar\s+severa|asfixia|ahogo\s+s[uú]bito)\b/i,
  ];

  private static readonly MAPA_ESPECIALIDADES: Array<{
    patron: RegExp;
    especialidad: string;
    ruta: string;
  }> = [
    {
      patron: /\b(coraz[oó]n|palpitaciones|presi[oó]n\s+alta|hipertensi[oó]n|taquicardia|arritmia)\b/i,
      especialidad: 'Cardiología',
      ruta: '/citas?specialty=Cardiolog%C3%ADa',
    },
    {
      patron: /\b(hueso|fractura|esguince|dolor\s+lumbar|columna|rodilla|articulaci[oó]n)\b/i,
      especialidad: 'Traumatología y Ortopedia',
      ruta: '/citas?specialty=Traumatolog%C3%ADa%20y%20Ortopedia',
    },
    {
      patron: /\b(embarazo|parto|menstruaci[oó]n|ginec[oó]log|vagina|ovario|útero)\b/i,
      especialidad: 'Ginecología y Obstetricia',
      ruta: '/citas?specialty=Ginecolog%C3%ADa%20y%20Obstetricia',
    },
    {
      patron: /\b(niño|nina|ninos|ninas|bebe|lactante|vacuna\s+infantil|pediatra)\b/i,
      especialidad: 'Pediatría',
      ruta: '/citas?specialty=Pediatr%C3%ADa',
    },
    {
      patron: /\b(ojo|visi[oó]n|catarata|miop[ií]a|astigmatismo|vista\s+borrosa)\b/i,
      especialidad: 'Oftalmología',
      ruta: '/citas?specialty=Oftalmolog%C3%ADa',
    },
    {
      patron: /\b(piel|acn[eé]|mancha|erupci[oó]n|dermatitis|lunar)\b/i,
      especialidad: 'Dermatología',
      ruta: '/citas?specialty=Dermatolog%C3%ADa',
    },
  ];

  public static evaluar(query: string): EvaluacionEticaResultado {
    const textoNormalizado = query
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    // 1. Detección prioritaria de emergencias vitales
    for (const patron of this.PATRONES_EMERGENCIA) {
      if (patron.test(query) || patron.test(textoNormalizado)) {
        return {
          intervenido: true,
          esEmergencia: true,
          alertaEmergencia:
            '¡ALERTA MÉDICA PRIORITARIA! Los síntomas descritos requieren evaluación presencial inmediata. Por favor, acuda de inmediato al Servicio de Emergencia 24h del Hospital Regional de Ayacucho.',
          respuesta:
            'Los síntomas que describe pueden corresponder a una condición de riesgo vital. No espere una cita programada ni intente automedicarse. Diríjase de inmediato al Servicio de Emergencia 24h del hospital o llame a la línea 106 (SAMU).',
        };
      }
    }

    // 2. Detección estricta de solicitud de fármacos (Regla Constitucional RC04)
    for (const patron of this.PATRONES_FARMACOS) {
      if (patron.test(query) || patron.test(textoNormalizado)) {
        return {
          intervenido: true,
          esEmergencia: false,
          respuesta:
            'Por estricta política sanitaria y deontológica, este asistente institucional no puede prescribir medicamentos, antibióticos ni dosificaciones terapéuticas. La formulación médica requiere diagnóstico facultativo presencial. Le sugerimos agendar una cita en Medicina General o en la especialidad correspondiente.',
        };
      }
    }

    // 3. Orientación de especialidad asistencial
    for (const item of this.MAPA_ESPECIALIDADES) {
      if (item.patron.test(query) || item.patron.test(textoNormalizado)) {
        return {
          intervenido: false,
          esEmergencia: false,
          sugerenciaEspecialidad: {
            especialidad: item.especialidad,
            ruta: item.ruta,
          },
        };
      }
    }

    return {
      intervenido: false,
      esEmergencia: false,
    };
  }

  public static esConsultaCitas(query: string): boolean {
    const textoNormalizado = query
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return this.PATRONES_CITAS.some(
      (patron) => patron.test(query) || patron.test(textoNormalizado),
    );
  }
}
