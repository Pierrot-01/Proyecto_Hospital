export type RepresentationRequest = {
  guardianDni: string
  dependentDni: string
  dependentName: string
  birthDate: string
  relationship: string
}

export type PendingReason = "identity-only" | "not-conclusive" | "unavailable" | "guardianship-review"

export type VerificationResult = {
  outcome: "confirmed"
  reference: string
  dependentName: string
  validUntil: string
  startsAt: string
  endsAt: string
} | {
  outcome: "not-conclusive"
  reason: Exclude<PendingReason, "unavailable">
} | UnavailableResult

type UnavailableResult = {
  outcome: "unavailable"
  reason: "unavailable"
}

type IdentityRecord = {
  dni: string
  name: string
  birthDate: string
}

type FiliationRecord = {
  guardianDni: string
  dependentDni: string
  parentalAuthority: boolean
}

// Fictitious sandbox data. Identity validation and filiation are separate checks;
// no real access to RENIEC family data is assumed.
const simulatedIdentityRegistry: IdentityRecord[] = [
  { dni: "73125846", name: "Lucas Quispe Rojas", birthDate: "2016-04-18" },
  { dni: "74210593", name: "Sofía Quispe Rojas", birthDate: "2019-09-02" },
]

const simulatedFiliationRegistry: FiliationRecord[] = [
  {
    guardianDni: "45872163",
    dependentDni: "73125846",
    parentalAuthority: true,
  },
]

// Fictitious DNI that simulates an unavailable filiation service.
const SIMULATED_OUTAGE_DNI = "79990001"

const MINOR_RELATIONSHIP = "Hijo(a) menor de edad"

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
}

function adulthoodDate(birthDate: string) {
  const date = new Date(`${birthDate}T00:00:00`)
  date.setFullYear(date.getFullYear() + 18)
  return date
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date)
}

export async function verifyRepresentation(
  request: RepresentationRequest,
): Promise<VerificationResult> {
  await new Promise((resolve) => setTimeout(resolve, 1200))

  // Guardianship and other relationships need evidence beyond parent-child filiation.
  if (request.relationship !== MINOR_RELATIONSHIP) {
    return { outcome: "not-conclusive", reason: "guardianship-review" }
  }

  if (request.dependentDni === SIMULATED_OUTAGE_DNI) {
    return { outcome: "unavailable", reason: "unavailable" }
  }

  const identity = simulatedIdentityRegistry.find(
    (record) =>
      record.dni === request.dependentDni &&
      record.birthDate === request.birthDate &&
      normalize(record.name) === normalize(request.dependentName),
  )

  if (!identity || adulthoodDate(identity.birthDate) <= new Date()) {
    return { outcome: "not-conclusive", reason: "not-conclusive" }
  }

  const filiation = simulatedFiliationRegistry.find(
    (record) =>
      record.guardianDni === request.guardianDni &&
      record.dependentDni === request.dependentDni,
  )

  // A matching identity alone never grants permissions.
  if (!filiation?.parentalAuthority) {
    return { outcome: "not-conclusive", reason: "identity-only" }
  }

  const adultDate = adulthoodDate(identity.birthDate)
  return {
    outcome: "confirmed",
    reference: `VF-SIM-${request.dependentDni.slice(-4)}`,
    dependentName: identity.name,
    validUntil: formatDate(adultDate),
    startsAt: new Date().toISOString(),
    endsAt: adultDate.toISOString(),
  }
}
