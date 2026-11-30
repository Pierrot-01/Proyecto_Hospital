import { zodResolver } from '@hookform/resolvers/zod';
import { LoginRequestSchema, type LoginRequest } from '@hhrh/contracts';
import { useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../../../shared/lib/http-client';
import { Button } from '../../../shared/ui/button';
import { Field } from '../../../shared/ui/field';
import { AlertCircleIcon } from '../../../shared/ui/icons';
import { Input } from '../../../shared/ui/input';
import { PasswordInput } from '../../../shared/ui/password-input';
import { useLogin } from '../hooks/use-login';

interface LocationState {
  from?: string;
}

export function LoginForm(): React.JSX.Element {
  const navigate = useNavigate();
  const location = useLocation();
  const login = useLogin();
  const resumenRef = useRef<HTMLDivElement>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginRequest>({
    resolver: zodResolver(LoginRequestSchema),
    defaultValues: { documentType: 'DNI', documentNumber: '', password: '' },
  });

  const mensajeError =
    login.error instanceof ApiError
      ? login.error.message
      : login.error !== null
        ? 'No se pudo iniciar sesión. Intente nuevamente.'
        : null;

  const erroresCampo = [
    errors.documentType?.message,
    errors.documentNumber?.message,
    errors.password?.message,
  ].filter((mensaje): mensaje is string => typeof mensaje === 'string');

  const hayErrores = mensajeError !== null || erroresCampo.length > 0;

  useEffect(() => {
    if (hayErrores) resumenRef.current?.focus();
  }, [hayErrores, mensajeError, erroresCampo.length]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await login.mutateAsync(values);
      const state = location.state as LocationState | null;
      const destino = state?.from ?? '/app';
      void navigate(destino, { replace: true });
    } catch {
      // El resumen de errores se muestra y recibe el foco.
    }
  });

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        void onSubmit(event);
      }}
      noValidate
      aria-describedby="login-descripcion"
    >
      {hayErrores ? (
        <div className="alert alert--error" role="alert" tabIndex={-1} ref={resumenRef}>
          <AlertCircleIcon size={18} />
          <div>
            <p style={{ margin: 0, fontWeight: 700 }}>No se pudo iniciar sesión</p>
            <ul style={{ margin: 'var(--space-1) 0 0', paddingLeft: '1.1rem' }}>
              {mensajeError !== null ? <li>{mensajeError}</li> : null}
              {erroresCampo.map((mensaje) => (
                <li key={mensaje}>{mensaje}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <Field id="login-document-type" label="Tipo de documento" required>
        <select
          id="login-document-type"
          className="select"
          aria-invalid={errors.documentType !== undefined}
          {...register('documentType')}
        >
          <option value="DNI">DNI</option>
          <option value="CE">Carné de extranjería</option>
          <option value="PASAPORTE">Pasaporte</option>
        </select>
      </Field>

      <Field
        id="login-document-number"
        label="Número de documento"
        required
        {...(errors.documentNumber?.message !== undefined
          ? { error: errors.documentNumber.message }
          : {})}
      >
        <Input
          id="login-document-number"
          autoComplete="username"
          inputMode="text"
          maxLength={20}
          placeholder="Ej. 45678912"
          aria-invalid={errors.documentNumber !== undefined}
          {...register('documentNumber')}
        />
      </Field>

      <Field
        id="login-password"
        label="Contraseña"
        required
        {...(errors.password?.message !== undefined ? { error: errors.password.message } : {})}
      >
        <PasswordInput
          id="login-password"
          autoComplete="current-password"
          aria-invalid={errors.password !== undefined}
          {...register('password')}
        />
      </Field>

      <Button type="submit" className="btn--full" loading={isSubmitting || login.isPending}>
        Iniciar sesión
      </Button>

      <div className="row row--between">
        <Link className="small" to="/forgot-password">
          ¿Olvidó su contraseña?
        </Link>
        <Link className="small" to="/register">
          Crear cuenta de paciente
        </Link>
      </div>
    </form>
  );
}
