/**
 * Regla de fidelidad: toda cifra de una respuesta redactada por IA (teléfonos, horas, montos,
 * cantidades) debe aparecer en las fuentes verificadas. Si no, la respuesta se descarta.
 */
export function respuestaEsFiel(respuesta: string, fuentes: Array<{ title: string; content: string }>): boolean {
  const normalizar = (t: string): string => t.replace(/[\s.\-–]/g, '');
  const texto = normalizar(fuentes.map((f) => `${f.title} ${f.content}`).join(' '));
  const sinLeyes = respuesta.replace(/Ley\s+N\.?\s*°?\s*\d+/gi, '');
  const cifras = sinLeyes.match(/\d[\d\s.\-–]*\d/g) ?? []; // números de 2+ dígitos
  return cifras.every((c) => texto.includes(normalizar(c)));
}
