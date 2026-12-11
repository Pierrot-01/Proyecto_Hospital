/**
 * Base de conocimiento verificada del asistente (RAG).
 *
 * Reglas de contenido:
 * - Datos del hospital: solo de sus páginas oficiales en gob.pe y del Minsa
 *   (documentacion_HRH/referencia/hospital-regional-ayacucho/README.md).
 * - Reglas del portal: tomadas del propio código del sistema (políticas y configuración).
 * - Nada de diagnósticos, dosis ni tratamientos.
 * Para cambiar un texto, edítalo aquí y sube la fecha de revisión: el sembrador lo actualiza al arrancar.
 */
export interface DocumentoVerificado {
  id: string;
  category: 'HOSPITAL' | 'PORTAL' | 'EMERGENCIA';
  title: string;
  content: string;
  keywords: string[];
  sourceDocument: string;
  sourceUrl: string;
}

export const FECHA_REVISION_BASE = '2026-12-10';

const GOB = 'https://www.gob.pe';
const CONTACTO = `${GOB}/institucion/hrayacucho/contacto-y-numeros-de-emergencias`;
const PROGRAMACION = `${GOB}/institucion/hrayacucho/informes-publicaciones/4477349-programacion-consultorios-externos-presencial-2026`;
const HISTORIA = `${GOB}/43328-hospital-regional-de-ayacucho-breve-resena-historica`;
const MINSA_SEDE = `${GOB}/institucion/minsa/noticias/49393-nuevo-hospital-regional-de-ayacucho-cuenta-con-moderna-infraestructura-equipamiento-y-centro-de-hemodialisis`;

export const BASE_CONOCIMIENTO: DocumentoVerificado[] = [
  // --- Hospital (fuentes oficiales) ---
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000001',
    category: 'HOSPITAL',
    title: 'Teléfonos del Hospital Regional de Ayacucho',
    content:
      'Central telefónica: 066-309190. Citas de consultorios externos: 066-309180. Atención en salud mental: 066-309208. Emergencias SAMU: 106 o 066-490530. Correo para trámites: tramites@hrayacucho.gob.pe.',
    keywords: ['telefono', 'numero', 'llamar', 'contacto', 'central', 'citas', 'correo', 'salud mental', 'comunicarme'],
    sourceDocument: 'Contacto y números de emergencias (gob.pe)',
    sourceUrl: CONTACTO,
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000002',
    category: 'HOSPITAL',
    title: 'Dirección del hospital',
    content:
      'El Hospital Regional de Ayacucho «Miguel Ángel Mariscal Llerena» está en la Av. Daniel Alcides Carrión N.° 212, distrito de Andrés Avelino Cáceres Dorregaray, Huamanga, Ayacucho.',
    keywords: ['direccion', 'ubicacion', 'donde', 'queda', 'llegar', 'avenida', 'carrion', 'huamanga', 'mapa'],
    sourceDocument: 'Contacto y números de emergencias (gob.pe)',
    sourceUrl: CONTACTO,
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000003',
    category: 'EMERGENCIA',
    title: 'Qué hacer en una emergencia',
    content:
      'Ante una emergencia, llame al SAMU al 106 o al 066-490530, o acuda de inmediato al servicio de emergencia del hospital. El portal y este asistente no atienden emergencias ni reemplazan la evaluación de un médico.',
    keywords: ['emergencia', 'urgencia', 'samu', 'ambulancia', 'grave', 'auxilio'],
    sourceDocument: 'Contacto y números de emergencias (gob.pe)',
    sourceUrl: CONTACTO,
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000004',
    category: 'HOSPITAL',
    title: 'Programación semanal de consultorios externos',
    content:
      'El hospital publica cada semana en gob.pe la programación de consultorios externos: qué consultorios atienden, los profesionales programados y el turno (M = mañana, T = tarde). Para pedir cita por teléfono, llame al 066-309180.',
    keywords: ['horario', 'horarios', 'programacion', 'consultorio', 'consultorios', 'turno', 'manana', 'tarde', 'semana', 'atencion', 'atienden'],
    sourceDocument: 'Programación Consultorios Externos Presencial 2026 (gob.pe)',
    sourceUrl: PROGRAMACION,
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000005',
    category: 'HOSPITAL',
    title: 'Especialidades de consultorio externo',
    content:
      'Según la programación oficial publicada para la semana del 23 al 30 de noviembre de 2026, atendieron, entre otros: Medicina Interna, Cardiología, Gastroenterología, Endocrinología, Neurología, Neumología, Hematología, Infectología, Cirugía, Urología, Oftalmología, Otorrinolaringología, Traumatología, Pediatría, Ginecología, Alto Riesgo Obstétrico, Planificación Familiar, Nutrición y Odontología. La lista cambia cada semana: revise la programación vigente.',
    keywords: ['especialidad', 'especialidades', 'servicios', 'cardiologia', 'pediatria', 'ginecologia', 'traumatologia', 'oftalmologia', 'odontologia', 'medicina', 'hay'],
    sourceDocument: 'Programación Consultorios Externos Presencial 2026 (gob.pe)',
    sourceUrl: PROGRAMACION,
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000006',
    category: 'HOSPITAL',
    title: 'Historia del hospital',
    content:
      'El hospital se inauguró el 25 de mayo de 1964 como Hospital Centro de Salud de Ayacucho. En 2003 adoptó el nombre de Miguel Ángel Mariscal Llerena, «el médico de los pobres». En agosto de 2019 se trasladó a su nueva sede en Andrés Avelino Cáceres.',
    keywords: ['historia', 'fundacion', 'aniversario', 'nombre', 'mariscal', 'llerena', 'inauguro', 'antiguo'],
    sourceDocument: 'Breve reseña histórica (gob.pe)',
    sourceUrl: HISTORIA,
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000007',
    category: 'HOSPITAL',
    title: 'Capacidad de la sede del hospital',
    content:
      'Según el Minsa (agosto de 2019), la sede cuenta con 200 camas hospitalarias, 38 consultorios externos, 26 camas de cuidados intensivos, salas de operaciones, 3 salas de parto y un centro de hemodiálisis con 8 equipos. Es un hospital de categoría III-1.',
    keywords: ['camas', 'capacidad', 'infraestructura', 'uci', 'hemodialisis', 'categoria', 'tamano', 'sede'],
    sourceDocument: 'Minsa: Nuevo Hospital Regional de Ayacucho (gob.pe)',
    sourceUrl: MINSA_SEDE,
  },
  // --- Portal (reglas del propio sistema) ---
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000101',
    category: 'PORTAL',
    title: 'Cómo reservar una cita en el portal',
    content:
      'Ingrese al portal con su número de documento y contraseña. Elija «Reservar cita», filtre por especialidad, escoja el médico, la fecha y el horario disponible, y confirme. La boleta de su cita queda en «Mis citas», donde puede descargarla. Si aún no tiene cuenta, puede crearla en «Crear cuenta».',
    keywords: ['reservar', 'reserva', 'cita', 'sacar', 'pedir', 'agendar', 'separar', 'turno', 'boleta', 'como'],
    sourceDocument: 'Portal HRA · Cómo usar el portal',
    sourceUrl: '/#portal',
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000102',
    category: 'PORTAL',
    title: 'Cómo cancelar una cita',
    content:
      'En «Mis citas» puede cancelar una cita con al menos 24 horas de anticipación. Si faltan menos de 24 horas, comuníquese con Admisión del hospital o llame al 066-309180.',
    keywords: ['cancelar', 'anular', 'cancelacion', 'cambiar', 'reprogramar', 'no puedo asistir', 'cita'],
    sourceDocument: 'Portal HRA · Normas del portal',
    sourceUrl: '/#normas',
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000103',
    category: 'PORTAL',
    title: 'Cómo crear una cuenta de paciente',
    content:
      'En «Crear cuenta» ingrese su DNI de 8 dígitos, la fecha de emisión del DNI, sus nombres, su fecha de nacimiento y su correo. Debe ser mayor de edad; un menor se registra en ventanilla con su representante. Le llegará un correo con un enlace para crear su contraseña, válido por 30 minutos. Revise también la carpeta de no deseados.',
    keywords: ['crear', 'cuenta', 'registrar', 'registro', 'registrarme', 'inscribir', 'usuario', 'correo', 'nuevo'],
    sourceDocument: 'Portal HRA · Crear cuenta',
    sourceUrl: '/register',
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000104',
    category: 'PORTAL',
    title: 'Por qué debo verificar mi identidad para ver resultados',
    content:
      'Una cuenta creada por la web sirve para reservar citas. Para ver resultados clínicos hay que verificar la identidad: en ventanilla de Admisión con su DNI, o desde el portal en «Verificar identidad», enviando una foto del DNI (anverso y reverso) y una selfie con el DNI, que Admisión revisa y aprueba. Así se protegen sus datos de salud.',
    keywords: ['verificar', 'verificacion', 'identidad', 'resultados', 'selfie', 'dni', 'no puedo ver', 'bloqueado', 'nivel'],
    sourceDocument: 'Portal HRA · Verificar identidad',
    sourceUrl: '/#normas',
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000105',
    category: 'PORTAL',
    title: 'Cuándo y cómo veo mis resultados',
    content:
      'Sus resultados de laboratorio e imágenes aparecen en «Mis resultados» cuando el médico de la especialidad los valida. Mientras tanto figuran «En proceso de validación médica». Puede ver o descargar el informe en PDF; cada enlace de descarga dura 15 minutos por seguridad.',
    keywords: ['resultados', 'resultado', 'analisis', 'laboratorio', 'examen', 'informe', 'pdf', 'descargar', 'imagenes', 'radiografia', 'listo'],
    sourceDocument: 'Portal HRA · Mis resultados',
    sourceUrl: '/#normas',
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000106',
    category: 'PORTAL',
    title: 'Representantes y pacientes menores de edad',
    content:
      'Un padre, madre o representante legal puede gestionar las citas y resultados de un menor u otro paciente cuando Admisión aprueba la representación con la constancia correspondiente. El menor se registra en ventanilla. La representación se puede revocar.',
    keywords: ['representante', 'representacion', 'hijo', 'hija', 'menor', 'nino', 'familiar', 'padre', 'madre', 'apoderado'],
    sourceDocument: 'Portal HRA · Normas del portal',
    sourceUrl: '/#normas',
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000107',
    category: 'PORTAL',
    title: 'Contraseña y seguridad de la cuenta',
    content:
      'La contraseña debe tener entre 12 y 128 caracteres, con mayúscula, minúscula, número y símbolo, sin espacios al inicio ni al final. Si la olvidó, use «¿Olvidó su contraseña?» y recibirá un enlace por correo válido por 30 minutos. Tras 5 intentos fallidos la cuenta se bloquea 15 minutos. La sesión se cierra tras 15 minutos sin actividad y dura como máximo 8 horas.',
    keywords: ['contrasena', 'clave', 'olvide', 'olvido', 'bloqueada', 'bloqueo', 'sesion', 'seguridad', 'cambiar', 'recuperar'],
    sourceDocument: 'Portal HRA · Normas del portal',
    sourceUrl: '/#normas',
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000108',
    category: 'PORTAL',
    title: 'Registro en ventanilla y boleta de acceso',
    content:
      'Si se registra en ventanilla, el agente de Admisión verifica su DNI y le entrega una boleta de acceso con una clave temporal válida por 72 horas. Al ingresar por primera vez, el portal le pedirá crear una contraseña nueva. Esa cuenta ya tiene la identidad verificada.',
    keywords: ['ventanilla', 'admision', 'boleta', 'clave temporal', 'presencial', 'registrarme', 'temporal'],
    sourceDocument: 'Portal HRA · Normas del portal',
    sourceUrl: '/#normas',
  },
  {
    id: '7a1d0c4e-1b2a-4c3d-9e01-000000000109',
    category: 'PORTAL',
    title: 'Qué puede hacer este asistente',
    content:
      'Este asistente automático responde dudas informativas sobre el hospital y el uso del portal, con base en información oficial. No da diagnósticos, no receta medicamentos y no reemplaza a un médico. No escriba datos personales. Para una consulta personal, llame a citas al 066-309180 o acérquese a Admisión.',
    keywords: ['asistente', 'ayuda', 'chatbot', 'inteligencia', 'artificial', 'quien eres', 'que haces', 'diagnostico'],
    sourceDocument: 'Portal HRA · Asistente',
    sourceUrl: '/#portal',
  },
];
