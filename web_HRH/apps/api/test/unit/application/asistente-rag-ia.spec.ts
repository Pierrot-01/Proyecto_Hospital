import { describe, expect, it, vi } from 'vitest';
import { ConsultarAsistenteUseCase } from '../../../src/modules/rag/application/use-cases/consultar-asistente.usecase';
import type { DocumentoGuia } from '../../../src/modules/rag/application/ports/knowledge-base.repository';
import { respuestaEsFiel } from '../../../src/modules/rag/domain/policies/fidelidad-respuesta';
import { anonimizarPregunta, GroqGeneradorAdapter } from '../../../src/modules/rag/infrastructure/adapters/groq-generador.adapter';
import { BASE_CONOCIMIENTO } from '../../../src/modules/rag/infrastructure/persistence/base-conocimiento';
import { KnowledgeBaseDrizzleRepository } from '../../../src/modules/rag/infrastructure/persistence/knowledge-base.drizzle-repository';

// Repositorio real con una base de datos falsa que devuelve la base de conocimiento verificada.
const filas = BASE_CONOCIMIENTO.map((d) => ({
  id: d.id, category: d.category, title: d.title, content: d.content, keywords: d.keywords,
  source_document: d.sourceDocument, official_reference: d.sourceUrl, source_url: d.sourceUrl,
}));
const repo = new KnowledgeBaseDrizzleRepository({ execute: vi.fn(async () => ({ rows: filas })) } as never);

describe('Base de conocimiento: encuentra el documento correcto', () => {
  it.each([
    ['¿Cuál es el número para sacar cita?', 'Teléfonos del Hospital Regional de Ayacucho'],
    ['¿Dónde queda el hospital?', 'Dirección del hospital'],
    ['¿Cómo cancelo mi cita?', 'Cómo cancelar una cita'],
    ['Olvidé mi contraseña', 'Contraseña y seguridad de la cuenta'],
    ['¿Cuándo salen mis resultados de laboratorio?', 'Cuándo y cómo veo mis resultados'],
    ['¿Cómo reservo una cita?', 'Cómo reservar una cita en el portal'],
    ['¿Cómo creo una cuenta?', 'Cómo crear una cuenta de paciente'],
    ['¿Hay pediatría?', 'Especialidades de consultorio externo'],
    ['Quiero ver los resultados de mi hijo menor', 'Representantes y pacientes menores de edad'],
  ])('«%s» → %s', async (pregunta, titulo) => {
    const docs = await repo.search(pregunta, 3);
    expect(docs.map((d) => d.title)).toContain(titulo);
    expect(docs[0]?.sourceUrl).toBeTruthy();
  });

  it('no inventa coincidencias para preguntas ajenas al hospital', async () => {
    expect(await repo.search('receta de pizza napolitana', 3)).toEqual([]);
  });

  it('cada documento tiene fuente, contenido y palabras clave', () => {
    for (const d of BASE_CONOCIMIENTO) {
      expect(d.sourceUrl).toMatch(/^(https:\/\/www\.gob\.pe\/|\/)/);
      expect(d.content.length).toBeGreaterThan(40);
      expect(d.keywords.length).toBeGreaterThan(3);
    }
    expect(new Set(BASE_CONOCIMIENTO.map((d) => d.id)).size).toBe(BASE_CONOCIMIENTO.length);
  });
});

const doc: DocumentoGuia = {
  id: 'd1', category: 'HOSPITAL', title: 'Teléfonos', keywords: [],
  content: 'Citas de consultorios externos: 066-309180. Emergencias SAMU: 106.', sourceUrl: 'https://www.gob.pe/x',
};
const kb = { search: vi.fn(async () => [doc]), searchVector: vi.fn(), searchDegradedKeyword: vi.fn(), save: vi.fn() };
const citas = { ejecutar: vi.fn(async () => ({ mensaje: 'Sus citas' })) };

describe('Asistente con IA redactora', () => {
  it('usa la respuesta de la IA cuando es fiel a la fuente', async () => {
    const generador = { redactar: vi.fn(async () => 'Puede llamar al 066-309180 para su cita.') };
    const uc = new ConsultarAsistenteUseCase(kb as never, citas as never, generador);
    const r = await uc.ejecutar({ query: '¿Número para citas?' });
    expect(r.mode).toBe('IA');
    expect(r.answer).toContain('066-309180');
    expect(r.sources[0]?.url).toBe('https://www.gob.pe/x');
  });

  it('descarta la IA si menciona una cifra que no está en la fuente', async () => {
    const generador = { redactar: vi.fn(async () => 'Llame al 066-999999.') };
    const uc = new ConsultarAsistenteUseCase(kb as never, citas as never, generador);
    const r = await uc.ejecutar({ query: '¿Número para citas?' });
    expect(r.mode).toBe('TEXTO_OFICIAL');
    expect(r.answer).toContain('066-309180');
  });

  it('si la IA falla, responde con el texto oficial', async () => {
    const generador = { redactar: vi.fn(async () => { throw new Error('caída'); }) };
    const uc = new ConsultarAsistenteUseCase(kb as never, citas as never, generador);
    const r = await uc.ejecutar({ query: '¿Número para citas?' });
    expect(r.mode).toBe('TEXTO_OFICIAL');
  });

  it('sin clave de IA responde con el texto oficial', async () => {
    const uc = new ConsultarAsistenteUseCase(kb as never, citas as never, null);
    expect((await uc.ejecutar({ query: '¿Número para citas?' })).mode).toBe('TEXTO_OFICIAL');
  });

  it('una emergencia nunca llega a la IA', async () => {
    const generador = { redactar: vi.fn() };
    const uc = new ConsultarAsistenteUseCase(kb as never, citas as never, generador);
    const r = await uc.ejecutar({ query: 'tengo dolor en el pecho opresivo' });
    expect(r.isEmergencyAlert).toBe(true);
    expect(r.mode).toBe('REGLA');
    expect(generador.redactar).not.toHaveBeenCalled();
  });
});

describe('Adaptador de Groq y salvaguardas', () => {
  it('envía instrucciones fijas y la pregunta sin números de documento', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: 'Llame al 066-309180.' } }] })));
    const g = new GroqGeneradorAdapter('gsk_x', 'llama-3.1-8b-instant', fetchFn as unknown as typeof fetch);
    expect(await g.redactar('Mi DNI es 72514836, ¿número de citas?', [doc])).toBe('Llame al 066-309180.');
    const body = JSON.parse(String((fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.messages[0].content).toContain('Nunca des diagnósticos');
    expect(body.messages[1].content).not.toContain('72514836');
  });

  it('devuelve null cuando el modelo dice que no encontró la respuesta', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: 'NO_ENCONTRADO' } }] })));
    const g = new GroqGeneradorAdapter('gsk_x', 'm', fetchFn as unknown as typeof fetch);
    expect(await g.redactar('¿precio?', [doc])).toBeNull();
  });

  it('anonimiza cifras largas y valida la fidelidad de las cifras', () => {
    expect(anonimizarPregunta('DNI 72514836')).toBe('DNI [número omitido]');
    expect(respuestaEsFiel('Llame al 066 309180 o al 106.', [doc])).toBe(true);
    expect(respuestaEsFiel('Atiende de 8 a 20 horas.', [doc])).toBe(false);
  });
});
