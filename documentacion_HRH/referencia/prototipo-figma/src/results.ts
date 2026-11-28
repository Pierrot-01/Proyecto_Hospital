export type ResultStatus = "PUBLICADO" | "VALIDADO" | "PENDIENTE_VALIDACION"

export type ResultCategory = "laboratory" | "imaging"

type PublishedDetails = {
  testType: string
  area: string
  signer: string
  signerCmp: string
  fileSize: string
}

export type StudyImage = {
  id: string
  label: string
  file?: File
  view: "pa" | "lateral"
  fileName: string
  fileSize: string
}

export type DiagnosticResult = {
  id: string
  patientId: string
  category: ResultCategory
  // Local date (YYYY-MM-DD) of the sample or study.
  date: string
  status: ResultStatus
  // Only published results expose clinical details (SDD 004 · US3, SDD 006 · US1).
  details?: PublishedDetails
  // Representative images (max 3, SDD 004 · US2) for imaging studies.
  images?: StudyImage[]
}

function offsetDate(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

// Fictitious in-memory results for the demo.
export const initialResults: DiagnosticResult[] = [
  {
    id: "LAB-2026-08812",
    patientId: "78451236",
    category: "laboratory",
    date: offsetDate(-2),
    status: "PENDIENTE_VALIDACION",
  },
  {
    id: "LAB-2026-08547",
    patientId: "78451236",
    category: "laboratory",
    date: offsetDate(-12),
    status: "PUBLICADO",
    details: {
      testType: "Hemograma completo",
      area: "Patología Clínica · Hematología",
      signer: "Dra. Verónica Alarcón Ruiz",
      signerCmp: "CMP 046218",
      fileSize: "1,2 MB",
    },
  },
  {
    id: "IMG-2026-01934",
    patientId: "78451236",
    category: "imaging",
    date: offsetDate(-5),
    status: "PUBLICADO",
    details: {
      testType: "Radiografía de tórax",
      area: "Diagnóstico por Imágenes · Radiología",
      signer: "Dr. Fernando Ugaz Medina",
      signerCmp: "CMP 039507",
      fileSize: "0,9 MB",
    },
    images: [
      {
        id: "IMG-2026-01934-1",
        label: "Proyección posteroanterior",
        view: "pa",
        fileName: "rx-torax-pa.png",
        fileSize: "2,4 MB",
      },
      {
        id: "IMG-2026-01934-2",
        label: "Proyección lateral",
        view: "lateral",
        fileName: "rx-torax-lateral.png",
        fileSize: "2,1 MB",
      },
    ],
  },
]
