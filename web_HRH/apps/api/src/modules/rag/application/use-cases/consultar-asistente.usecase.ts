import { Inject, Injectable } from '@nestjs/common';
import type {
  RagQueryInput,
  RagQueryResponse,
  RagSourceItem,
} from '@hhrh/contracts';
import type { KnowledgeBaseRepository } from '../ports/knowledge-base.repository';
import {
  DISCLAIMER_CLINICO_OBLIGATORIO,
  PoliticaRagEtico,
} from '../../domain/policies/politica-rag-etico';
import { ConsultarProximasCitasAsistenteUseCase } from './consultar-proximas-citas-asistente.usecase';

@Injectable()
export class ConsultarAsistenteUseCase {
  constructor(
    @Inject('KnowledgeBaseRepository')
    private readonly kbRepo: KnowledgeBaseRepository,
    private readonly citasAsistenteUseCase: ConsultarProximasCitasAsistenteUseCase,
  ) {}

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
      };
    }

    // 3. Búsqueda semántica en guías institucionales
    const documentos = await this.kbRepo.search(input.query, 2);

    let answer = '';
    const sources: RagSourceItem[] = [];

    if (documentos.length > 0) {
      const mejorDoc = documentos[0]!;
      answer = `Según la fuente documental verificada para "${mejorDoc.title}":\n\n${mejorDoc.content}`;

      for (const doc of documentos) {
        sources.push({
          title: doc.title,
          category: doc.category,
          excerpt: doc.content.slice(0, 160) + '...',
          score: Number((doc.score ?? 0).toFixed(2)),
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
    };
  }
}
