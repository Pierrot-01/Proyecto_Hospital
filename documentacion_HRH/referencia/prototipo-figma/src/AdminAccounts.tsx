import { useState } from "react"
import {
  type SystemRole,
  type AccountStatus,
  type UserAccount,
  type AuditEvent,
  ALL_ROLES,
  initialUnifiedAccounts as initialAccounts,
  roleToProfile,
} from "./mockStore"

export type { SystemRole, AccountStatus, UserAccount }
export { ALL_ROLES, initialAccounts }

type AdminAccountsProps = {
  accounts?: UserAccount[]
  onAccountsChange?: (accounts: UserAccount[]) => void
  onAddAuditEvent?: (event: Omit<AuditEvent, "id" | "timestampUtc">) => void
  onRevokeSessionOfCurrentAccount?: (accountId: string) => void
}

export default function AdminAccounts({
  accounts: propAccounts,
  onAccountsChange,
  onAddAuditEvent,
  onRevokeSessionOfCurrentAccount,
}: AdminAccountsProps = {}) {
  const [localAccounts, setLocalAccounts] = useState<UserAccount[]>(initialAccounts)
  const accounts = propAccounts ?? localAccounts

  const [searchTerm, setSearchTerm] = useState("")
  const [filterRole, setFilterRole] = useState<string>("ALL")
  const [notice, setNotice] = useState<string>("")
  const [isCreating, setIsCreating] = useState(false)

  // New account form state
  const [newDocType, setNewDocType] = useState<"DNI" | "CE">("DNI")
  const [newDocNum, setNewDocNum] = useState("")
  const [newName, setNewName] = useState("")
  const [newEmail, setNewEmail] = useState("")
  const [newRole, setNewRole] = useState<SystemRole>("Personal de laboratorio")

  const filteredAccounts = accounts.filter((acc) => {
    const matchesSearch =
      acc.fullName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      acc.documentNumber.includes(searchTerm) ||
      acc.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (acc.code && acc.code.toLowerCase().includes(searchTerm.toLowerCase()))
    const matchesRole = filterRole === "ALL" || acc.role === filterRole
    return matchesSearch && matchesRole
  })

  function notify(msg: string) {
    setNotice(msg)
    setTimeout(() => setNotice(""), 7000)
  }

  function updateAccounts(updater: (prev: UserAccount[]) => UserAccount[]) {
    const next = updater(accounts)
    if (onAccountsChange) {
      onAccountsChange(next)
    } else {
      setLocalAccounts(next)
    }
  }

  function handleCreateAccount(e: React.FormEvent) {
    e.preventDefault()

    const duplicateDoc = accounts.some(
      (a) => a.documentNumber.trim() === newDocNum.trim(),
    )
    if (duplicateDoc) {
      notify("Error: Ya existe una cuenta registrada con ese número de documento.")
      return
    }

    const duplicateEmail = accounts.some(
      (a) => a.email.toLowerCase().trim() === newEmail.toLowerCase().trim(),
    )
    if (duplicateEmail) {
      notify("Error: Ya existe una cuenta registrada con ese correo electrónico.")
      return
    }

    const profileInfo = roleToProfile(newRole)
    const newAccount: UserAccount = {
      id: `usr-${Date.now().toString().slice(-4)}`,
      documentType: newDocType,
      documentNumber: newDocNum.trim(),
      fullName: newName.trim(),
      email: newEmail.trim().toLowerCase(),
      role: newRole,
      status: "ACTIVA",
      password: "", // Primera credencial pendiente per Plan 001
      activeSessions: 0,
      failedAttempts: 0,
      lockedUntil: null,
      lastLogin: "Sin registro previo",
      createdAt: new Date().toLocaleDateString("es-PE"),
      area: profileInfo.area,
      profile: profileInfo.profile,
    }

    updateAccounts((cur) => [newAccount, ...cur])
    setIsCreating(false)
    setNewDocNum("")
    setNewName("")
    setNewEmail("")
    notify(
      `Cuenta creada en estado ACTIVA para ${newAccount.fullName} (${newAccount.role}). Conforme al Plan 001 (primera credencial pendiente de definición), el mecanismo de entrega de credenciales iniciales para personal no está formalizado; la cuenta no tiene credenciales de acceso inmediato hasta definir dicho protocolo.`,
    )

    onAddAuditEvent?.({
      userId: "PER-0006",
      userName: "Ing. Carlos Morales",
      userRole: "Administrador",
      action: "CREATE_ACCOUNT",
      resourceType: "user_account",
      resourceId: newAccount.id,
      outcome: "EXITO",
      ipOrigin: "192.168.10.5",
      details: `Alta de cuenta para ${newAccount.fullName} (${newAccount.documentNumber}) con rol ${newAccount.role}. Primera credencial pendiente según Plan 001.`,
    })
  }

  function handleStatusChange(account: UserAccount, newStatus: AccountStatus) {
    if (account.role === "Administrador" && newStatus !== "ACTIVA") {
      const activeAdmins = accounts.filter(
        (a) => a.role === "Administrador" && a.status === "ACTIVA",
      )
      if (activeAdmins.length <= 1) {
        notify("Operación denegada: No se puede suspender o bloquear al único administrador activo.")
        return
      }
    }

    updateAccounts((current) =>
      current.map((a) => {
        if (a.id === account.id) {
          const sessions = newStatus === "ACTIVA" ? a.activeSessions : 0
          return { ...a, status: newStatus, activeSessions: sessions }
        }
        return a
      }),
    )

    if (newStatus !== "ACTIVA") {
      onRevokeSessionOfCurrentAccount?.(account.id)
    }

    notify(`Estado de la cuenta de ${account.fullName} actualizado a ${newStatus}.`)

    onAddAuditEvent?.({
      userId: "PER-0006",
      userName: "Ing. Carlos Morales",
      userRole: "Administrador",
      action: "CHANGE_STATUS",
      resourceType: "user_account",
      resourceId: account.id,
      outcome: "EXITO",
      ipOrigin: "192.168.10.5",
      details: `Estado de la cuenta de ${account.fullName} modificado a ${newStatus}. Sesiones activas invalidadas.`,
    })
  }

  function handleRoleChange(account: UserAccount, newRole: SystemRole) {
    if (account.role === "Administrador" && newRole !== "Administrador") {
      const activeAdmins = accounts.filter(
        (a) => a.role === "Administrador" && a.status === "ACTIVA",
      )
      if (activeAdmins.length <= 1) {
        notify("Operación denegada: No se puede retirar el rol al último administrador activo del sistema.")
        return
      }
    }

    const { profile, area } = roleToProfile(newRole)
    updateAccounts((current) =>
      current.map((a) => (a.id === account.id ? { ...a, role: newRole, profile, area } : a)),
    )
    notify(`Rol de ${account.fullName} actualizado a ${newRole}. Aplica en su siguiente solicitud o inicio de sesión.`)

    onAddAuditEvent?.({
      userId: "PER-0006",
      userName: "Ing. Carlos Morales",
      userRole: "Administrador",
      action: "CHANGE_ROLE",
      resourceType: "user_account",
      resourceId: account.id,
      outcome: "EXITO",
      ipOrigin: "192.168.10.5",
      details: `Rol de ${account.fullName} actualizado a ${newRole}.`,
    })
  }

  function handleRevokeSessions(account: UserAccount) {
    updateAccounts((current) =>
      current.map((a) => (a.id === account.id ? { ...a, activeSessions: 0 } : a)),
    )
    onRevokeSessionOfCurrentAccount?.(account.id)
    notify(`Sesiones activas de ${account.fullName} revocadas inmediatamente. La sesión activa (si correspondía) ha sido invalidada.`)

    onAddAuditEvent?.({
      userId: "PER-0006",
      userName: "Ing. Carlos Morales",
      userRole: "Administrador",
      action: "REVOKE_SESSION",
      resourceType: "user_session",
      resourceId: account.id,
      outcome: "EXITO",
      ipOrigin: "192.168.10.5",
      details: `Revocación de sesiones activas del usuario ${account.fullName}.`,
    })
  }

  return (
    <main className="work">
      <header>
        <small>Portal Asistencial y Administrativo · Gobierno de TI</small>
        <h1>Administración de Cuentas, Roles y Sesiones</h1>
        <p>
          Control de acceso RBAC institucional. El Administrador gobierna credenciales y roles; carece de acceso clínico.
        </p>
      </header>

      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}

      {/* Summary indicators */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 my-6">
        <div className="sheet py-4">
          <small className="uppercase tracking-wider text-xs text-[#64748B]">Total cuentas</small>
          <p className="text-2xl font-bold text-[#0A4D68] mt-1">{accounts.length}</p>
        </div>
        <div className="sheet py-4">
          <small className="uppercase tracking-wider text-xs text-[#64748B]">Cuentas activas</small>
          <p className="text-2xl font-bold text-[#00A896] mt-1">
            {accounts.filter((a) => a.status === "ACTIVA").length}
          </p>
        </div>
        <div className="sheet py-4">
          <small className="uppercase tracking-wider text-xs text-[#64748B]">Suspendidas / Bloqueadas</small>
          <p className="text-2xl font-bold text-[#E76F51] mt-1">
            {accounts.filter((a) => a.status !== "ACTIVA").length}
          </p>
        </div>
        <div className="sheet py-4">
          <small className="uppercase tracking-wider text-xs text-[#64748B]">Sesiones abiertas</small>
          <p className="text-2xl font-bold text-[#088395] mt-1">
            {accounts.reduce((sum, a) => sum + a.activeSessions, 0)}
          </p>
        </div>
      </div>

      {/* Action bar */}
      <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between mb-6">
        <div className="flex flex-1 gap-3">
          <input
            type="search"
            placeholder="Buscar por nombre, documento o correo..."
            className="field-control max-w-md text-sm"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <select
            className="field-control max-w-xs text-sm"
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value)}
          >
            <option value="ALL">Todos los roles ({ALL_ROLES.length})</option>
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <button
          className="solid text-sm whitespace-nowrap"
          onClick={() => setIsCreating(true)}
        >
          + Nueva cuenta institucional
        </button>
      </div>

      {/* Modal for creating a new account */}
      {isCreating && (
        <dialog open className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 w-full h-full">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[#CBD5E1]">
            <h2 className="text-xl font-bold text-[#0A4D68]">Crear nueva cuenta de usuario</h2>
            <p className="text-xs text-[#64748B] mt-1">
              Registro administrativo RBAC. Conforme a la política institucional, no se permiten documentos ni correos duplicados.
            </p>

            <form onSubmit={handleCreateAccount} className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs font-semibold text-[#0F172A] block mb-1">Tipo</label>
                  <select
                    className="field-control text-sm"
                    value={newDocType}
                    onChange={(e) => setNewDocType(e.target.value as "DNI" | "CE")}
                  >
                    <option value="DNI">DNI</option>
                    <option value="CE">CE</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="text-xs font-semibold text-[#0F172A] block mb-1">N° de documento</label>
                  <input
                    required
                    className="field-control text-sm"
                    maxLength={newDocType === "DNI" ? 8 : 12}
                    placeholder={newDocType === "DNI" ? "8 dígitos" : "Carnet extranjería"}
                    value={newDocNum}
                    onChange={(e) => setNewDocNum(e.target.value.replace(/\D/g, ""))}
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#0F172A] block mb-1">Nombres y apellidos completos</label>
                <input
                  required
                  className="field-control text-sm"
                  placeholder="Ej. Dr. Mario Silva Campos"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#0F172A] block mb-1">Correo electrónico institucional</label>
                <input
                  required
                  type="email"
                  className="field-control text-sm"
                  placeholder="ejemplo@hospitalmercedes.gob.pe"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#0F172A] block mb-1">Rol institucional inicial</label>
                <select
                  className="field-control text-sm"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as SystemRole)}
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                <strong>Aviso de primera credencial (Plan 001):</strong> La cuenta se crea en estado ACTIVA.
                El mecanismo de entrega de primera credencial para personal está pendiente de especificación; la cuenta
                no tendrá credencial operativa de acceso inmediato hasta definirse dicho flujo.
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className="px-4 py-2 text-sm text-[#64748B] hover:text-[#0F172A]"
                >
                  Cancelar
                </button>
                <button type="submit" className="solid text-sm">
                  Registrar cuenta
                </button>
              </div>
            </form>
          </div>
        </dialog>
      )}

      {/* Accounts table */}
      <div className="sheet overflow-x-auto p-0">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B] uppercase tracking-wider">
              <th className="px-4 py-3">Identidad</th>
              <th className="px-4 py-3">Documento / Correo</th>
              <th className="px-4 py-3">Rol asignado</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3">Sesiones</th>
              <th className="px-4 py-3 text-right">Gestión de seguridad</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {filteredAccounts.map((account) => {
              const isAdmin = account.role === "Administrador"
              return (
                <tr key={account.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-4 py-3">
                    <strong className="block text-[#0F172A] font-semibold">{account.fullName}</strong>
                    <span className="text-xs text-[#64748B]">
                      {account.code ? `${account.code} · ` : ""}ID: {account.id}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs text-[#0A4D68]">
                      {account.documentType} {account.documentNumber}
                    </div>
                    <div className="text-xs text-[#64748B]">{account.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      className="text-xs rounded-md border border-[#CBD5E1] bg-white px-2 py-1 font-medium text-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#088395]"
                      value={account.role}
                      onChange={(e) => handleRoleChange(account, e.target.value as SystemRole)}
                    >
                      {ALL_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <select
                        className={`text-xs font-semibold rounded-full px-2.5 py-0.5 border ${
                          account.status === "ACTIVA"
                            ? "bg-[#00A896]/10 text-[#007A6E] border-[#00A896]/30"
                            : account.status === "BLOQUEADA"
                              ? "bg-[#E76F51]/10 text-[#B83A1B] border-[#E76F51]/30"
                              : "bg-gray-100 text-gray-700 border-gray-300"
                        }`}
                        value={account.status}
                        onChange={(e) => handleStatusChange(account, e.target.value as AccountStatus)}
                      >
                        <option value="ACTIVA">ACTIVA</option>
                        <option value="SUSPENDIDA">SUSPENDIDA</option>
                        <option value="BLOQUEADA">BLOQUEADA</option>
                      </select>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-block size-2 rounded-full ${
                          account.activeSessions > 0 ? "bg-[#00A896]" : "bg-gray-300"
                        }`}
                      />
                      <span className="text-xs text-[#475569]">
                        {account.activeSessions} sesión(es)
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={account.activeSessions === 0}
                      onClick={() => handleRevokeSessions(account)}
                      className="text-xs font-semibold px-2.5 py-1 rounded bg-[#F8FAFC] border border-[#CBD5E1] text-[#E76F51] hover:bg-[#FDF0E6] hover:border-[#E76F51] disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      Revocar sesiones
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </main>
  )
}
