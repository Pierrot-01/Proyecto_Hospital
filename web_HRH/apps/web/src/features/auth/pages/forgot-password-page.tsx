import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { ForgotPasswordRequestSchema, type ForgotPasswordRequest } from '@hhrh/contracts';
import { motion } from 'motion/react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { asegurarCsrf, authApi } from '../api/auth.api';
import { propsDocumento } from '../../../shared/lib/campos-formulario';
import { Button } from '../../../shared/ui/button';
import { Field } from '../../../shared/ui/field';
import { CheckCircleIcon, HospitalMarkIcon } from '../../../shared/ui/icons';
import { Input } from '../../../shared/ui/input';
import { HOSPITAL } from '../../../shared/config/hospital';

export function ForgotPasswordPage(): React.JSX.Element {
  const [enviado, setEnviado] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordRequest>({
    resolver: zodResolver(ForgotPasswordRequestSchema),
    defaultValues: { documentType: 'DNI', documentNumber: '' },
  });

  const solicitud = useMutation<void, Error, ForgotPasswordRequest>({
    mutationFn: async (values) => {
      await asegurarCsrf();
      return authApi.forgotPassword(values);
    },
    onSuccess: () => {
      setEnviado(true);
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await solicitud.mutateAsync(values);
    } catch {
      // La respuesta es genérica por diseño; se muestra el mismo mensaje.
      setEnviado(true);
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
            <div className="auth-hero__sub">Recuperación de acceso</div>
          </div>
        </div>

        <div className="auth-hero__body">
          <h1>Recupere el acceso a su cuenta</h1>
          <p className="auth-hero__lead">
            Para proteger su privacidad, no confirmamos si un documento está registrado. Si su
            cuenta está activa, enviaremos un enlace seguro a su correo registrado.
          </p>
        </div>

        <p className="auth-hero__footer">
          El enlace enviado tiene una vigencia de 30 minutos y solo puede utilizarse una vez.
        </p>
      </aside>

      <main className="auth-main">
        <motion.section
          className="auth-card"
          aria-labelledby="forgot-titulo"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          <div className="auth-card__header">
            <h2 id="forgot-titulo" style={{ marginBottom: 'var(--space-1)' }}>
              ¿Olvidó su contraseña?
            </h2>
            {!enviado ? (
              <p className="auth-card__hint">
                Ingrese el tipo y número de documento asociado a su cuenta.
              </p>
            ) : null}
          </div>

          {enviado ? (
            <div className="stack">
              <div className="alert alert--success" role="status">
                <CheckCircleIcon size={18} />
                <div>
                  Si el documento está registrado en una cuenta activa, recibirá un enlace para
                  restablecer la contraseña. El enlace vence en 30 minutos y solo puede usarse una
                  vez.
                </div>
              </div>
              <Link className="btn btn--secondary btn--full" to="/login">
                Volver al inicio de sesión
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
              <Field id="forgot-document-type" label="Tipo de documento" required>
                <select
                  id="forgot-document-type"
                  className="select"
                  {...register('documentType')}
                  aria-invalid={errors.documentType !== undefined}
                >
                  <option value="DNI">DNI</option>
                  <option value="CE">Carné de extranjería</option>
                  <option value="PASAPORTE">Pasaporte</option>
                </select>
              </Field>

              <Field
                id="forgot-document-number"
                label="Número de documento"
                required
                {...(errors.documentNumber?.message !== undefined
                  ? { error: errors.documentNumber.message }
                  : {})}
              >
                <Input
                  id="forgot-document-number"
                  autoComplete="username"
                  {...propsDocumento(watch('documentType'))}
                  aria-invalid={errors.documentNumber !== undefined}
                  {...register('documentNumber')}
                />
              </Field>

              <Button
                type="submit"
                className="btn--full"
                loading={isSubmitting || solicitud.isPending}
              >
                Enviar instrucciones
              </Button>

              <Link className="small" to="/login">
                Volver al inicio de sesión
              </Link>
            </form>
          )}
        </motion.section>
      </main>
    </div>
  );
}
