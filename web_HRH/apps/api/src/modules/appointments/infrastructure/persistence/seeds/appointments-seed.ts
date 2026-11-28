import { type Database } from '../../../../../shared/database/database.module';
import { doctorSchedules, doctors, specialties } from '../schema';

export const ESPECIALIDADES_INICIALES = [
  // Especialidades Médicas / Clínicas (13)
  {
    code: 'MED_INT',
    name: 'Medicina Interna',
    description: 'Diagnóstico y tratamiento integral de patologías multisistémicas del adulto.',
  },
  {
    code: 'PEDI',
    name: 'Pediatría',
    description: 'Atención médica integral del recién nacido, infante y adolescente.',
  },
  {
    code: 'CARD',
    name: 'Cardiología',
    description: 'Prevención, diagnóstico y tratamiento de enfermedades cardiovasculares.',
  },
  {
    code: 'NEUMO',
    name: 'Neumología',
    description: 'Atención especializada de afecciones respiratorias y pulmonares.',
  },
  {
    code: 'GASTRO',
    name: 'Gastroenterología',
    description: 'Diagnóstico y manejo de enfermedades del tracto digestivo, hígado y vías biliares.',
  },
  {
    code: 'NEFRO',
    name: 'Nefrología',
    description: 'Prevención y tratamiento de afecciones renales e hipertensión arterial asociada.',
  },
  {
    code: 'NEURO',
    name: 'Neurología',
    description: 'Atención de patologías del sistema nervioso central y periférico.',
  },
  {
    code: 'ENDOC',
    name: 'Endocrinología',
    description: 'Manejo de trastornos hormonales, tiroideos, metabólicos y diabetes mellitus.',
  },
  {
    code: 'REUMA',
    name: 'Reumatología',
    description: 'Diagnóstico y terapia de afecciones articulares y autoinmunes.',
  },
  {
    code: 'HEMATO',
    name: 'Hematología',
    description: 'Estudio y manejo de patologías hematológicas y coagulopatías.',
  },
  {
    code: 'DERMA',
    name: 'Dermatología',
    description: 'Cuidado y tratamiento médico de enfermedades de la piel, pelo y uñas.',
  },
  {
    code: 'ALERGO',
    name: 'Alergología e Inmunología',
    description: 'Evaluación y tratamiento de reacciones alérgicas y estados de inmunodeficiencia.',
  },
  {
    code: 'PSIQU',
    name: 'Psiquiatría',
    description: 'Evaluación y abordaje médico de la salud mental y trastornos del ánimo.',
  },

  // Especialidades Quirúrgicas (9)
  {
    code: 'CIR_GEN',
    name: 'Cirugía General',
    description: 'Intervenciones y manejo quirúrgico de patologías abdominales y de partes blandas.',
  },
  {
    code: 'GIN_OBS',
    name: 'Ginecología y Obstetricia',
    description: 'Salud reproductiva, control prenatal y salud ginecológica integral.',
  },
  {
    code: 'TRAUMA',
    name: 'Traumatología y Ortopedia',
    description: 'Atención de lesiones traumáticas y quirúrgicas del sistema musculoesquelético.',
  },
  {
    code: 'URO',
    name: 'Urología',
    description: 'Diagnóstico y tratamiento quirúrgico de las vías urinarias y aparato reproductor masculino.',
  },
  {
    code: 'OFTAL',
    name: 'Oftalmología',
    description: 'Cuidado y cirugía de patologías de la visión y estructuras oculares.',
  },
  {
    code: 'OTORRINO',
    name: 'Otorrinolaringología',
    description: 'Diagnóstico médico-quirúrgico de enfermedades de oído, nariz y garganta.',
  },
  {
    code: 'CIR_CARD',
    name: 'Cirugía Cardiovascular',
    description: 'Tratamiento quirúrgico de afecciones cardíacas y de grandes vasos.',
  },
  {
    code: 'CIR_PLAS',
    name: 'Cirugía Plástica y Quemados',
    description: 'Reconstrucción tisular y tratamiento quirúrgico de quemaduras y secuelas.',
  },
  {
    code: 'CIR_CABC',
    name: 'Cirugía de Cabeza y Cuello',
    description: 'Intervenciones especializadas en patologías tumorales y benignas cervicofaciales.',
  },

  // Especialidades de Apoyo y Triaje (2)
  {
    code: 'MED_GEN',
    name: 'Medicina General',
    description: 'Evaluación clínica inicial, triaje asistencial y derivación a especialidades.',
  },
  {
    code: 'MED_FIS',
    name: 'Medicina Física y Rehabilitación',
    description: 'Rehabilitación integral motora, funcional y fisioterapia ambulatoria.',
  },
];

export async function sembrarEspecialidadesYMedicos(db: Database, medicoUserId: string): Promise<void> {
  // 1. Sembrar Especialidades
  const especialidadesInsertadas = await db
    .insert(specialties)
    .values(ESPECIALIDADES_INICIALES)
    .onConflictDoNothing({ target: specialties.code })
    .returning();

  if (especialidadesInsertadas.length === 0) {
    return;
  }

  const cardio = especialidadesInsertadas.find((e) => e.code === 'CARD');
  if (!cardio) return;

  // 2. Sembrar Médico de Prueba (asociado al usuario con rol MEDICO)
  const [medicoInsertado] = await db
    .insert(doctors)
    .values({
      userId: medicoUserId,
      specialtyId: cardio.id,
      cmpNumber: 'CMP-048291',
      rneNumber: 'RNE-021940',
      active: true,
    })
    .onConflictDoNothing({ target: doctors.cmpNumber })
    .returning();

  if (!medicoInsertado) return;

  // 3. Sembrar Agendas Médicas (Turnos de Lunes a Viernes)
  const turnos = [1, 2, 3, 4, 5].map((dia) => ({
    doctorId: medicoInsertado.id,
    dayOfWeek: dia,
    startTime: '07:30',
    endTime: '13:00',
    slotDurationMinutes: 20,
    consultorio: 'Consultorio 104 - Pabellón A (Cardiología)',
    active: true,
  }));

  await db.insert(doctorSchedules).values(turnos);
}
