/**
 * Nombre visible de un médico con su tratamiento («Dr.»).
 * Si el registro ya trae «Dr.» o «Dra.» en los nombres, no lo repite.
 */
const TRATAMIENTO = /^dra?\.\s*/i;

export function nombreVisibleMedico(nombres: string, apellidos: string): string {
  const completo = `${nombres} ${apellidos}`.trim().replace(/\s+/g, ' ');
  return TRATAMIENTO.test(completo) ? completo : `Dr. ${completo}`;
}
