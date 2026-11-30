/**
 * Contenido de la presentación pública del hospital.
 *
 * Fuentes (todas públicas y oficiales):
 * - Reseña histórica: gob.pe/43328-hospital-regional-de-ayacucho-breve-resena-historica
 * - Misión, visión y valores: gob.pe/institucion/hrayacucho/institucional
 * - Cifras de la sede 2019: notas de prensa del Minsa del 5 y 6 de agosto de 2019
 * - Contactos: gob.pe/institucion/hrayacucho/contacto-y-numeros-de-emergencias
 * - Reglas del portal: specs 001–006 del proyecto (no son reglas del hospital)
 * - Derechos del usuario: Ley N.° 29414
 */

export interface Hito {
  anio: string;
  titulo: string;
  detalle: string;
}

export const HISTORIA: Hito[] = [
  {
    anio: '1963',
    titulo: 'Inicio de funciones',
    detalle:
      'Culmina la construcción con el Fondo Nacional de Salud y Bienestar Social. Asume la primera dirección el Dr. Augusto Llontop.',
  },
  {
    anio: '1964',
    titulo: 'Inauguración oficial',
    detalle:
      'El 25 de mayo se inaugura como Hospital Centro de Salud de Ayacucho, fecha que se celebra como aniversario institucional.',
  },
  {
    anio: 'Décadas siguientes',
    titulo: 'Crecimiento institucional',
    detalle:
      'Pasa a ser Hospital General Base de Ayacucho, luego Hospital de Apoyo de Huamanga y hoy Hospital Regional de Ayacucho.',
  },
  {
    anio: '2003',
    titulo: '«El médico de los pobres»',
    detalle:
      'Adopta el nombre del médico ayacuchano Miguel Ángel Mariscal Llerena, mediante el Decreto Regional N.° 004-03-GRA/PRES.',
  },
  {
    anio: '2019',
    titulo: 'Nueva sede',
    detalle:
      'En agosto inicia funciones la nueva sede en Andrés Avelino Cáceres, con una inversión de más de 460 millones de soles.',
  },
];

export const CIFRAS = [
  { valor: '200', etiqueta: 'camas hospitalarias' },
  { valor: '38', etiqueta: 'consultorios externos' },
  { valor: '26', etiqueta: 'camas de cuidados intensivos' },
  { valor: '24 h', etiqueta: 'de hemodiálisis en tres turnos' },
];

export const IDENTIDAD = [
  {
    titulo: 'Misión',
    texto:
      'Somos un hospital regional especializado y comprometido en brindar atención integral de salud a la población ayacuchana, con calidad, equidad y oportunidad, con tecnología actualizada y actividad docente.',
  },
  {
    titulo: 'Visión',
    texto:
      'Ser una organización de salud líder en la atención de la salud integral y centro de capacitación regional, que garantice la calidad de los servicios, con satisfacción plena de los usuarios.',
  },
];

export const VALORES = [
  { nombre: 'Calidad', texto: 'Máximo beneficio para los usuarios externos e internos.' },
  { nombre: 'Equidad', texto: 'Una atención que contribuye a eliminar las inequidades.' },
  { nombre: 'Integridad', texto: 'Garantizar la integridad de la atención de salud.' },
  { nombre: 'Eficiencia', texto: 'Optimizar los recursos para la satisfacción del usuario.' },
];

export const ESPECIALIDADES = [
  'Medicina interna',
  'Cardiología',
  'Neurología',
  'Endocrinología',
  'Gastroenterología',
  'Pediatría',
  'Ginecología',
  'Traumatología',
  'Oftalmología',
  'Otorrinolaringología',
  'Urología',
  'Neurocirugía',
  'Cirugía oncológica',
  'Odontología',
];

export const PASOS_PORTAL = [
  {
    titulo: 'Cree su cuenta',
    texto:
      'Regístrese en línea con su DNI para reservar citas, o en ventanilla de Admisión, donde recibe su Boleta de acceso con una clave temporal.',
  },
  {
    titulo: 'Reserve su cita',
    texto:
      'Elija especialidad, médico y horario según la programación oficial. Si no puede asistir, cancele con 24 horas de anticipación.',
  },
  {
    titulo: 'Consulte sus resultados',
    texto:
      'Verifique su identidad (foto de su DNI y selfie, o en ventanilla). Solo verá informes firmados por un médico.',
  },
  {
    titulo: 'Gestione a su familia',
    texto:
      'Un representante legal puede ver citas y resultados de un familiar después de presentar su constancia en Admisión.',
  },
];

export const PERFILES = [
  { rol: 'Paciente', texto: 'Reserva y cancela citas, y descarga sus resultados validados.' },
  { rol: 'Representante legal', texto: 'Gestiona citas y resultados de un familiar autorizado.' },
  { rol: 'Admisión', texto: 'Verifica constancias y aprueba representaciones presenciales.' },
  { rol: 'Laboratorio e Imágenes', texto: 'Carga informes y estudios para revisión médica.' },
  { rol: 'Médico informante', texto: 'Revisa, firma o devuelve los resultados antes de publicarlos.' },
  { rol: 'Administración y Auditoría', texto: 'Gestiona cuentas y agendas, y revisa la bitácora.' },
];

export const NORMAS_PORTAL = [
  'Su cuenta es personal e intransferible: no comparta su contraseña con nadie.',
  'Tras 5 intentos fallidos en 15 minutos, la cuenta se bloquea temporalmente.',
  'La sesión expira a los 30 minutos de inactividad y, como máximo, a las 8 horas.',
  'Las citas solo pueden cancelarse con al menos 24 horas de anticipación.',
  'Cada acceso a información clínica queda registrado en la bitácora de auditoría.',
  'Sus datos personales están protegidos por la Ley N.° 29733.',
];

export const DERECHOS = [
  'Acceso a los servicios de salud.',
  'Acceso a la información sobre su estado de salud y su atención.',
  'Atención y recuperación de la salud con respeto a su dignidad.',
  'Consentimiento informado antes de procedimientos y tratamientos.',
  'Protección de sus derechos, incluido presentar reclamos en el Libro de Reclamaciones.',
];

export const RECOMENDACIONES = [
  'Lleve su documento de identidad el día de su cita.',
  'Revise la programación semanal de consultorios publicada en gob.pe.',
  'Ante una emergencia no use el portal: acuda a Emergencia o llame al SAMU (106).',
];
