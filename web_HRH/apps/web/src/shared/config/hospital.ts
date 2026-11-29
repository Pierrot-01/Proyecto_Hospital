/**
 * Identidad institucional del Hospital Regional de Ayacucho.
 *
 * Datos tomados solo de fuentes públicas oficiales (gob.pe/hrayacucho y notas del Minsa). Ver
 * documentacion_HRH/referencia/hospital-regional-ayacucho/README.md. No añadir datos que no
 * figuren en esas fuentes.
 */
export const HOSPITAL = {
  nombreOficial: 'Hospital Regional de Ayacucho "Miguel Ángel Mariscal Llerena"',
  nombre: 'Hospital Regional de Ayacucho',
  nombreCorto: 'Hospital Regional',
  eponimo: '"Miguel Ángel Mariscal Llerena"',
  sigla: 'HRA',
  ciudad: 'Huamanga',
  region: 'Ayacucho',
  categoria: 'III-1',
  direccion:
    'Av. Daniel Alcides Carrión N.° 212, Andrés Avelino Cáceres Dorregaray, Huamanga, Ayacucho, Perú',
  correo: 'tramites@hrayacucho.gob.pe',
  telefonoCentral: '066-309190',
  telefonoCitas: '066-309180',
  telefonoSaludMental: '066-309208',
  samu: '106',
  telefonoSamu: '066-490530',
  dominioCorreoEjemplo: 'hospital-ayacucho.example.pe',
  enlaces: {
    gobPe: 'https://www.gob.pe/hrayacucho',
    programacion:
      'https://www.gob.pe/institucion/hrayacucho/informes-publicaciones/4477349-programacion-consultorios-externos-presencial-2026',
    transparencia:
      'https://www.gob.pe/institucion/hrayacucho/pages/60937-hospital-regional-de-ayacucho-consultar-informacion-de-transparencia',
    contacto: 'https://www.gob.pe/institucion/hrayacucho/contacto-y-numeros-de-emergencias',
    historia: 'https://www.gob.pe/43328-hospital-regional-de-ayacucho-breve-resena-historica',
  },
} as const;
