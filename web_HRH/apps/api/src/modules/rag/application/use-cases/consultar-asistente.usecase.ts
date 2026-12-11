import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type {
  RagQueryInput,
  RagQueryResponse,
  RagSourceItem,
} from '@hhrh/contracts';
import type { DocumentoGuia, KnowledgeBaseRepository } from '../ports/knowledge-base.repository';
import { GENERADOR_RESPUESTA, type GeneradorRespuestaPort } from '../ports/generador-respuesta.port';
import { respuestaEsFiel } from '../../domain/policies/fidelidad-respuesta';
import {
  DISCLAIMER_CLINICO_OBLIGATORIO,
  PoliticaRagEtico,
} from '../../domain/policies/politica-rag-etico';
import { ConsultarProximasCitasAsistenteUseCase } from './consultar-proximas-citas-asistente.usecase';

@Injectable()
export class ConsultarAsistenteUseCase {
  private readonly logger = new Logger(ConsultarAsistenteUseCase.name);

  constructor(
    @Inject('KnowledgeBaseRepository')
    private readonly kbRepo: KnowledgeBaseRepository,
    private readonly citasAsistenteUseCase: ConsultarProximasCitasAsistenteUseCase,
    @Optional() @Inject(GENERADOR_RESPUESTA)
    private readonly generador?: GeneradorRespuestaPort | null,
  ) {}

  /**
   * La IA solo redacta con los documentos recuperados. Si no hay generador, falla, no encuentra
   * la respuesta o menciona una cifra que no está en las fuentes, se usa el texto oficial.
   */
  private async redactarConIA(pregunta: string, documentos: DocumentoGuia[]): Promise<string | null> {
    if (!this.generador) return null;
    try {
      const texto = await this.generador.redactar(pregunta, documentos);
      if (texto && respuestaEsFiel(texto, documentos)) return texto;
      if (texto) this.logger.warn('Respuesta de IA descartada: menciona cifras que no están en las fuentes.');
      return null;
    } catch (error) {
      this.logger.warn(`IA no disponible, se usa el texto oficial: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }

  async ejecutar(input: RagQueryInput, actorUserId?: string): Promise<RagQueryResponse> {
    const evaluacion = PoliticaRagEtico.evaluar(input.query);

    // 1. Si la consulta fue interceptada por emergencia vital o solicitud indebida de fármacos (RC04)
    if (evaluacion.intervenido) {
      return {
        answer: evaluacion.respuesta ?? '',
        disclaimer: DISCLAIMER_CLINICO_OBLIGATORIO,
        isEmergencyAlert: evaluacion.esEmergencia,
        emergencyNotice: evaluacion.alertaEmergencia ?? null,
        suggestedSpecialty: null,
        sources: [],
        mode: 'REGLA',
      };
    }

    // 2. Consulta conversacional de citas médicas del paciente (HU-RAG-03)
    if (PoliticaRagEtico.esConsultaCitas(input.query)) {
      const respCitas = await this.citasAsistenteUseCase.ejecutar(actorUserId);
      return {
        answer: respCitas.mensaje,
        disclaimer: DISCLAIMER_CLINICO_OBLIGATORIO,
        isEmergencyAlert: false,
        emergencyNotice: null,
        suggestedSpecialty: null,
        sources: [],
        mode: 'REGLA',
      };
    }

    // 3. Búsqueda semántica en guías institucionales
    const documentos = await this.kbRepo.search(input.query, 3);

    let answer = '';
    let mode: 'IA' | 'TEXTO_OFICIAL' = 'TEXTO_OFICIAL';
    const sources: RagSourceItem[] = [];

    if (documentos.length > 0) {
      const mejorDoc = documentos[0]!;
      const redactada = await this.redactarConIA(input.query, documentos);
      if (redactada) {
        answer = redactada;
        mode = 'IA';
      } else {
        answer = `Según la fuente documental verificada para "${mejorDoc.title}":\n\n${mejorDoc.content}`;
      }

      for (const doc of documentos) {
        sources.push({
          title: doc.title,
          category: doc.category,
          excerpt: doc.content.slice(0, 160) + '...',
          score: Number((doc.score ?? 0).toFixed(2)),
          url: doc.sourceUrl ?? null,
        });
      }
    } else {
      answer =
        'No encontramos indicaciones específicas en nuestras guías hospitalarias para la consulta realizada. Le recomendamos acercarse a ventanillas de Admisión del Hospital Regional de Ayacucho o agendar una cita médica en Medicina General para una orientación personalizada.';
    }

    // 3. Complementar con sugerencia de especialidad si se identificaron síntomas correlacionados
    let suggestedSpecialty = null;
    if (evaluacion.sugerenciaEspecialidad) {
      suggestedSpecialty = {
        specialtyName: evaluacion.sugerenciaEspecialidad.especialidad,
        actionUrl: evaluacion.sugerenciaEspecialidad.ruta,
      };
      answer += `\n\nPara la evaluación de sus síntomas, le sugerimos consultar con la especialidad de ${evaluacion.sugerenciaEspecialidad.especialidad}.`;
    }

    return {
      answer,
      disclaimer: DISCLAIMER_CLINICO_OBLIGATORIO,
      isEmergencyAlert: false,
      emergencyNotice: null,
      suggestedSpecialty,
      sources,
      mode,
    };
  }
}
