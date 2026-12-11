import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { NewPasswordSchema, type ResetPasswordRequest } from '@hhrh/contracts';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { asegurarCsrf, authApi } from '../api/auth.api';
import { Button } from '../../../shared/ui/button';
import { Field } from '../../../shared/ui/field';
import { AlertCircleIcon, CheckCircleIcon, HospitalMarkIcon } from '../../../shared/ui/icons';
import { PasswordInput } from '../../../shared/ui/password-input';
import { PasswordMatch, PasswordRequirements } from '../../../shared/ui/password-requirements';
import { HOSPITAL } from '../../../shared/config/hospital';

const FormularioResetSchema = z
  .object({
    newPassword: NewPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirme la nueva contraseña.'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Las contraseñas no coinciden.',
  });

type FormularioReset = z.infer<typeof FormularioResetSchema>;

function leerTokenDeFragmento(): string | null {
  const hash = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  if (hash.length === 0) return null;
  const token = new URLSearchParams(hash).get('token');
  if (token !== null) {
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}`,
    );
  }
  return token;
}

export function ResetPasswordPage(): React.JSX.Element {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [completado, setCompletado] = useState(false);
  const leido = useRef(false);

  useEffect(() => {
    if (leido.current) return;
    leido.current = true;
    setToken(leerTokenDeFragmento());
  }, []);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormularioReset>({
    resolver: zodResolver(FormularioResetSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const restablecer = useMutation<void, Error, ResetPasswordRequest>({
    mutationFn: async (values) => {
      await asegurarCsrf();
      return authApi.resetPassword(values);
    },
    onSuccess: () => {
      setCompletado(true);
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    if (token === null || token === undefined) return;
    try {
      await restablecer.mutateAsync({ token, newPassword: values.newPassword });
    } catch {
      // El error se muestra en el resumen inferior.
    }
  });

  return (
    <div className="auth-shell">
      <aside className="auth-hero">
        <div className="auth-hero__brand">
          <span className="auth-hero__badge" aria-hidden="true">
            <HospitalMarkIcon size={22} />
          </span>
          <div>
            <div className="auth-hero__org">{HOSPITAL.nombre}</div>
            <div className="auth-hero__sub">Actualización de credenciales</div>
          </div>
        </div>

        <div className="auth-hero__body">
          <h1>Defina una nueva contraseña</h1>
          <p className="auth-hero__lead">
            Al guardar su nueva contraseña, se cerrarán automáticamente las sesiones abiertas en
            otros dispositivos para proteger su cuenta.
          </p>
        </div>

        <p className="auth-hero__footer">
          Elija una frase o combinación de al menos 12 caracteres que no utilice en otros servicios.
        </p>
      </aside>

      <main className="auth-main">
        <motion.section
          className="auth-card"
          aria-labelledby="reset-titulo"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          <div className="auth-card__header">
            <h2 id="reset-titulo" style={{ marginBottom: 'var(--space-1)' }}>
              Restablecer contraseña
            </h2>
          </div>

          {token === undefined ? (
            <p className="muted">Verificando enlace…</p>
          ) : completado ? (
            <div className="stack">
              <div className="alert alert--success" role="status">
                <CheckCircleIcon size={18} />
                <div>
                  Contraseña actualizada. Todas las sesiones anteriores fueron cerradas.
                </div>
              </div>
              <Link className="btn btn--primary btn--full" to="/login">
                Iniciar sesión
              </Link>
            </div>
          ) : token === null ? (
            <div className="stack">
              <div className="alert alert--error" role="alert">
                <AlertCircleIcon size={18} />
                <div>El enlace no es válido o ya fue utilizado. Solicite uno nuevo.</div>
              </div>
              <Link className="btn btn--secondary btn--full" to="/forgot-password">
                Solicitar nuevo enlace
              </Link>
            </div>
          ) : (
            <form
              className="stack"
              onSubmit={(event) => {
                void onSubmit(event);
              }}
              noValidate
            >
              {restablecer.error !== null ? (
                <div className="alert alert--error" role="alert">
                  <AlertCircleIcon size={18} />
                  <div>{restablecer.error.message}</div>
                </div>
              ) : null}

              <Field
                id="reset-new-password"
                label="Nueva contraseña"
                                required
                {...(errors.newPassword?.message !== undefined
                  ? { error: errors.newPassword.message }
                  : {})}
              >
                <PasswordInput
                  id="reset-new-password"
                  autoComplete="new-password"
                  aria-invalid={errors.newPassword !== undefined}
                  aria-describedby="reset-requisitos"
                  {...register('newPassword')}
                />
              </Field>
              <PasswordRequirements valor={watch('newPassword') ?? ''} id="reset-requisitos" />

              <Field
                id="reset-confirm-password"
                label="Confirmar contraseña"
                required
                {...(errors.confirmPassword?.message !== undefined
                  ? { error: errors.confirmPassword.message }
                  : {})}
              >
                <PasswordInput
                  id="reset-confirm-password"
                  autoComplete="new-password"
                  aria-invalid={errors.confirmPassword !== undefined}
                  {...register('confirmPassword')}
                />
                <PasswordMatch
                  nueva={watch('newPassword') ?? ''}
                  confirmacion={watch('confirmPassword') ?? ''}
                />
              </Field>

              <Button
                type="submit"
                className="btn--full"
                loading={isSubmitting || restablecer.isPending}
              >
                Guardar nueva contraseña
              </Button>
            </form>
          )}
        </motion.section>
      </main>
    </div>
  );
}
