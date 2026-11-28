import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DocumentType, RoleCode, UserStatus, UserSummary } from '@hhrh/contracts';
import { ApiError } from '../../../shared/lib/http-client';
import { Button } from '../../../shared/ui/button';
import { Dialog } from '../../../shared/ui/dialog';
import { EmptyState } from '../../../shared/ui/empty-state';
import { Field } from '../../../shared/ui/field';
import {
  AlertCircleIcon,
  CheckCircleIcon,
  ClockIcon,
  LockIcon,
  PlusIcon,
} from '../../../shared/ui/icons';
import { Input } from '../../../shared/ui/input';
import { Skeleton } from '../../../shared/ui/skeleton';
import { useToast } from '../../../shared/ui/toast-context';
import { usersApi } from '../api/users.api';

const TODOS_LOS_ROLES: RoleCode[] = [
  'PACIENTE',
  'REPRESENTANTE',
  'AGENTE_ADMISION',
  'LABORATORIO',
  'IMAGENES',
  'MEDICO',
  'VALIDADOR',
  'ADMINISTRADOR',
  'AUDITOR',
];

function estadoBadge(status: UserStatus): { clase: string; icono: React.JSX.Element } {
  if (status === 'ACTIVO') {
    return { clase: 'badge badge--success', icono: <CheckCircleIcon size={13} /> };
  }
  if (status === 'BLOQUEADO') {
    return { clase: 'badge badge--danger', icono: <LockIcon size={13} /> };
  }
  return { clase: 'badge badge--warning', icono: <ClockIcon size={13} /> };
}

export function UsersAdminPage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const { mostrar } = useToast();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<UserStatus | ''>('');
  const [roleFilter, setRoleFilter] = useState<RoleCode | ''>('');
  const [actionError, setActionError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [docType, setDocType] = useState<DocumentType>('DNI');
  const [docNumber, setDocNumber] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<RoleCode[]>(['LABORATORIO']);
  const [createError, setCreateError] = useState<string | null>(null);

  const [rolesTarget, setRolesTarget] = useState<UserSummary | null>(null);
  const [editRoles, setEditRoles] = useState<RoleCode[]>([]);
  const [rolesError, setRolesError] = useState<string | null>(null);

  const [editTarget, setEditTarget] = useState<UserSummary | null>(null);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ['admin', 'users', page, search, statusFilter, roleFilter],
    queryFn: ({ signal }) =>
      usersApi.list(
        {
          page,
          pageSize: 15,
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(roleFilter ? { role: roleFilter } : {}),
          ...(search.trim() ? { q: search.trim() } : {}),
        },
        signal,
      ),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      usersApi.create({
        documentType: docType,
        documentNumber: docNumber.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim() ? email.trim() : null,
        roles: selectedRoles,
      }),
    onSuccess: async (created) => {
      setCreateError(null);
      setCreateOpen(false);
      setDocNumber('');
      setFirstName('');
      setLastName('');
      setEmail('');
      setSelectedRoles(['LABORATORIO']);
      mostrar('Usuario creado en estado INACTIVO', {
        description: `${created.firstName} ${created.lastName} (${created.documentNumber}). Actívelo para emitir su enlace de primer acceso.`,
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err: unknown) => {
      setCreateError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo crear la cuenta.',
      );
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: UserStatus }) =>
      usersApi.update(id, { status }),
    onSuccess: async (updated) => {
      setActionError(null);
      mostrar('Estado de cuenta actualizado', {
        description: `${updated.firstName} ${updated.lastName} ahora está ${updated.status}.`,
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo actualizar el estado del usuario.',
      );
    },
  });

  const rolesMutation = useMutation({
    mutationFn: () => {
      if (!rolesTarget) throw new Error('Usuario no seleccionado.');
      return usersApi.assignRoles(rolesTarget.id, { roles: editRoles });
    },
    onSuccess: async (updated) => {
      setRolesError(null);
      setRolesTarget(null);
      mostrar('Roles actualizados', {
        description: `${updated.firstName} ${updated.lastName}: ${updated.roles.join(', ')}`,
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err: unknown) => {
      setRolesError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudieron actualizar los roles.',
      );
    },
  });

  const editMutation = useMutation({
    mutationFn: () => {
      if (!editTarget) throw new Error('Usuario no seleccionado.');
      return usersApi.update(editTarget.id, {
        firstName: editFirstName.trim(),
        lastName: editLastName.trim(),
        email: editEmail.trim() ? editEmail.trim() : null,
        phone: editPhone.trim() ? editPhone.trim() : null,
      });
    },
    onSuccess: async (updated) => {
      setEditError(null);
      setEditTarget(null);
      setActionError(null);
      mostrar('Datos de cuenta actualizados', {
        description: `${updated.firstName} ${updated.lastName} (${updated.email ?? 'Sin correo'}).`,
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err: unknown) => {
      setEditError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudieron actualizar los datos de la cuenta.',
      );
    },
  });

  const unlockMutation = useMutation({
    mutationFn: (id: string) => usersApi.unlock(id),
    onSuccess: async () => {
      setActionError(null);
      mostrar('Cuenta desbloqueada', {
        description: 'El usuario volvió al estado ACTIVO.',
        tone: 'success',
      });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'No se pudo desbloquear la cuenta.',
      );
    },
  });

  const revokeSessionsMutation = useMutation({
    mutationFn: (id: string) => usersApi.revokeSessions(id),
    onSuccess: (res) => {
      setActionError(null);
      mostrar('Sesiones revocadas', {
        description: `Se revocaron ${res.revokedCount} sesión(es) activa(s).`,
        tone: 'success',
      });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof ApiError ? err.message : 'No se pudieron revocar las sesiones.',
      );
    },
  });

  const toggleRole = (
    list: RoleCode[],
    setter: (next: RoleCode[]) => void,
    role: RoleCode,
  ): void => {
    if (list.includes(role)) {
      setter(list.filter((r) => r !== role));
    } else {
      setter([...list, role]);
    }
  };

  return (
    <div className="stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Gobierno de Identidad</span>
          <h1>Administración de Cuentas y Roles</h1>
          <p className="page-header__desc">
            Alta en estado INACTIVO, activación con primer acceso por correo, asignación de roles y
            revocación inmediata de sesiones (protección del último administrador).
          </p>
        </div>
        <div className="page-header__actions">
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
          >
            <PlusIcon size={16} />
            <span>Nuevo usuario</span>
          </Button>
        </div>
      </header>

      <section className="card">
        <div className="filter-bar">
          <Field id="users-search" label="Buscar">
            <Input
              id="users-search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="DNI, nombre o correo"
            />
          </Field>
          <Field id="users-status-filter" label="Estado">
            <select
              id="users-status-filter"
              className="select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as UserStatus | '');
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              <option value="ACTIVO">ACTIVO</option>
              <option value="INACTIVO">INACTIVO</option>
              <option value="BLOQUEADO">BLOQUEADO</option>
            </select>
          </Field>
          <Field id="users-role-filter" label="Rol">
            <select
              id="users-role-filter"
              className="select"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as RoleCode | '');
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              {TODOS_LOS_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </section>

      {actionError ? (
        <div role="alert" className="alert alert--error">
          <AlertCircleIcon size={18} />
          <div>{actionError}</div>
        </div>
      ) : null}

      {listQuery.isPending ? (
        <Skeleton height="6rem" label="Cargando usuarios" />
      ) : listQuery.isError ? (
        <div role="alert" className="alert alert--error">
          <AlertCircleIcon size={18} />
          <div>
            {listQuery.error instanceof ApiError
              ? listQuery.error.message
              : 'No se pudo cargar la lista de usuarios.'}
          </div>
        </div>
      ) : listQuery.data.items.length === 0 ? (
        <EmptyState
          illustration="documents"
          title="Sin usuarios coincidentes"
          description="Ajuste los filtros o registre un nuevo usuario."
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Documento / Correo</th>
                <th>Roles</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {listQuery.data.items.map((u) => {
                const badge = estadoBadge(u.status);
                return (
                  <tr key={u.id}>
                    <td>
                      <strong>
                        {u.firstName} {u.lastName}
                      </strong>
                    </td>
                    <td>
                      <span className="mono">
                        {u.documentType} {u.documentNumber}
                      </span>
                      <div className="xs muted">
                        {u.email ?? 'Sin correo'}
                        {u.phone ? ` · ${u.phone}` : ''}
                      </div>
                    </td>
                    <td>
                      <div className="row" style={{ gap: 'var(--space-1)' }}>
                        {u.roles.map((r) => (
                          <span key={r} className="badge badge--info">
                            {r}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className={badge.clase}>
                        {badge.icono}
                        <span>{u.status}</span>
                      </span>
                    </td>
                    <td>
                      <div className="row" style={{ gap: 'var(--space-2)' }}>
                        {u.status === 'BLOQUEADO' ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            loading={unlockMutation.isPending}
                            onClick={() => unlockMutation.mutate(u.id)}
                          >
                            Desbloquear
                          </Button>
                        ) : u.status === 'INACTIVO' ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              loading={statusMutation.isPending}
                              onClick={() => statusMutation.mutate({ id: u.id, status: 'ACTIVO' })}
                            >
                              Activar
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              loading={statusMutation.isPending}
                              onClick={() =>
                                statusMutation.mutate({ id: u.id, status: 'BLOQUEADO' })
                              }
                            >
                              Bloquear
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              loading={statusMutation.isPending}
                              onClick={() =>
                                statusMutation.mutate({ id: u.id, status: 'INACTIVO' })
                              }
                            >
                              Desactivar
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              loading={statusMutation.isPending}
                              onClick={() =>
                                statusMutation.mutate({ id: u.id, status: 'BLOQUEADO' })
                              }
                            >
                              Bloquear
                            </Button>
                          </>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setEditTarget(u);
                            setEditFirstName(u.firstName);
                            setEditLastName(u.lastName);
                            setEditEmail(u.email ?? '');
                            setEditPhone(u.phone ?? '');
                            setEditError(null);
                          }}
                        >
                          Editar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setRolesTarget(u);
                            setEditRoles([...u.roles]);
                            setRolesError(null);
                          }}
                        >
                          Roles
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          loading={revokeSessionsMutation.isPending}
                          onClick={() => revokeSessionsMutation.mutate(u.id)}
                        >
                          Revocar sesiones
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {listQuery.data ? (
        <div className="pagination">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Anterior
          </Button>
          <span className="small muted tabular-nums">
            Página {page} · Total {listQuery.data.total}
          </span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={listQuery.data.items.length < 15}
            onClick={() => setPage((p) => p + 1)}
          >
            Siguiente
          </Button>
        </div>
      ) : null}

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Registrar nuevo usuario"
        description="La cuenta nace en estado INACTIVO sin contraseña visible; al activarla se envía el enlace de primer acceso al correo registrado."
      >
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            setCreateError(null);
            if (selectedRoles.length === 0) {
              setCreateError('Seleccione al menos un rol.');
              return;
            }
            createMutation.mutate();
          }}
        >
          <div className="form-grid">
            <Field id="create-doc-type" label="Tipo doc." required>
              <select
                id="create-doc-type"
                className="select"
                value={docType}
                onChange={(e) => setDocType(e.target.value as DocumentType)}
              >
                <option value="DNI">DNI</option>
                <option value="CE">CE</option>
                <option value="PASAPORTE">PASAPORTE</option>
              </select>
            </Field>
            <Field id="create-doc-num" label="Número de documento" required>
              <Input
                id="create-doc-num"
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                required
              />
            </Field>
          </div>

          <div className="form-grid">
            <Field id="create-first-name" label="Nombres" required>
              <Input
                id="create-first-name"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                required
              />
            </Field>
            <Field id="create-last-name" label="Apellidos" required>
              <Input
                id="create-last-name"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                required
              />
            </Field>
          </div>

          <Field id="create-email" label="Correo institucional / personal">
            <Input
              id="create-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nombre@hospital-las-mercedes.gob.pe"
            />
          </Field>

          <fieldset
            style={{
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-3)',
              margin: 0,
            }}
          >
            <legend className="field__label" style={{ padding: '0 var(--space-1)' }}>
              Roles asignados *
            </legend>
            <div className="checkbox-grid">
              {TODOS_LOS_ROLES.map((r) => (
                <label key={r} className="checkbox-card">
                  <input
                    type="checkbox"
                    checked={selectedRoles.includes(r)}
                    onChange={() => toggleRole(selectedRoles, setSelectedRoles, r)}
                  />
                  <span>{r}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {createError ? (
            <div role="alert" className="alert alert--error">
              <AlertCircleIcon size={18} />
              <div>{createError}</div>
            </div>
          ) : null}

          <div className="row row--end">
            <Button type="submit" variant="primary" loading={createMutation.isPending}>
              Crear usuario
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={editTarget !== null}
        onOpenChange={(open) => {
          if (!open) setEditTarget(null);
        }}
        title="Editar datos de cuenta"
        description={
          editTarget
            ? `${editTarget.documentType} ${editTarget.documentNumber}`
            : undefined
        }
      >
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            setEditError(null);
            editMutation.mutate();
          }}
        >
          <div className="form-grid">
            <Field id="edit-first-name" label="Nombres" required>
              <Input
                id="edit-first-name"
                value={editFirstName}
                onChange={(e) => setEditFirstName(e.target.value)}
                required
              />
            </Field>
            <Field id="edit-last-name" label="Apellidos" required>
              <Input
                id="edit-last-name"
                value={editLastName}
                onChange={(e) => setEditLastName(e.target.value)}
                required
              />
            </Field>
          </div>

          <Field id="edit-email" label="Correo institucional / personal">
            <Input
              id="edit-email"
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              placeholder="nombre@hospital-las-mercedes.gob.pe"
            />
          </Field>

          <Field id="edit-phone" label="Teléfono">
            <Input
              id="edit-phone"
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              placeholder="Ej. 987654321"
            />
          </Field>

          {editError ? (
            <div role="alert" className="alert alert--error">
              <AlertCircleIcon size={18} />
              <div>{editError}</div>
            </div>
          ) : null}

          <div className="row row--end">
            <Button type="submit" variant="primary" loading={editMutation.isPending}>
              Guardar cambios
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={rolesTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRolesTarget(null);
        }}
        title="Asignar roles de usuario"
        description={
          rolesTarget
            ? `${rolesTarget.firstName} ${rolesTarget.lastName} (${rolesTarget.documentNumber})`
            : undefined
        }
      >
        <div className="checkbox-grid">
          {TODOS_LOS_ROLES.map((r) => (
            <label key={r} className="checkbox-card">
              <input
                type="checkbox"
                checked={editRoles.includes(r)}
                onChange={() => toggleRole(editRoles, setEditRoles, r)}
              />
              <span>{r}</span>
            </label>
          ))}
        </div>

        {rolesError ? (
          <div role="alert" className="alert alert--error">
            <AlertCircleIcon size={18} />
            <div>{rolesError}</div>
          </div>
        ) : null}

        <div className="row row--end">
          <Button
            type="button"
            variant="primary"
            disabled={editRoles.length === 0}
            loading={rolesMutation.isPending}
            onClick={() => rolesMutation.mutate()}
          >
            Guardar roles
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
