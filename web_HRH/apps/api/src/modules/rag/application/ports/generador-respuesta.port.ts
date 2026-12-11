import type { DocumentoGuia } from './knowledge-base.repository';

/**
 * Redacta una respuesta en lenguaje natural usando SOLO los documentos verificados recibidos.
 * Devuelve null cuando los documentos no contienen la respuesta: el caso de uso entonces
 * responde con el texto oficial o con el mensaje de "sin información".
 */
export interface GeneradorRespuestaPort {
  redactar(pregunta: string, documentos: DocumentoGuia[]): Promise<string | null>;
}

export const GENERADOR_RESPUESTA = 'GeneradorRespuesta';
