import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { NewPasswordSchema, PasswordSchema, type ChangePasswordRequest } from '@hhrh/contracts';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { asegurarCsrf, authApi } from '../api/auth.api';
import { SESSION_QUERY_KEY, useSession } from '../hooks/use-session';
import { useToast } from '../../../shared/ui/toast-context';
import { Button } from '../../../shared/ui/button';
import { Field } from '../../../shared/ui/field';
import { AlertCircleIcon, AlertTriangleIcon } from '../../../shared/ui/icons';
import { PasswordInput } from '../../../shared/ui/password-input';
import { PasswordMatch, PasswordRequirements } from '../../../shared/ui/password-requirements';

const FormularioCambioSchema = z
  .object({
    currentPassword: PasswordSchema,
    newPassword: NewPasswordSchema,
    confirmPassword: z.string().min(1, 'Confirme la nueva contraseña.'),
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    path: ['newPassword'],
    message: 'La nueva contraseña debe ser distinta a la actual.',
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Las contraseñas no coinciden.',
  });

type FormularioCambio = z.infer<typeof FormularioCambioSchema>;

export function ChangePasswordPage(): React.JSX.Element {
  const { mostrar } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: sesion } = useSession();
  // Spec 008: la cuenta entró con la clave temporal de su Boleta de acceso.
  const claveTemporal = sesion?.mustChangePassword === true;

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormularioCambio>({
    resolver: zodResolver(FormularioCambioSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const cambiar = useMutation<void, Error, ChangePasswordRequest>({
    mutationFn: async (values) => {
      await asegurarCsrf();
      return authApi.changePassword(values);
    },
    onSuccess: async () => {
      reset();
      mostrar('Contraseña actualizada', {
        tone: 'success',
        description: claveTemporal
          ? 'Ya puede usar el portal con su nueva contraseña.'
          : 'Las demás sesiones activas fueron cerradas.',
      });
      await queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY });
      if (claveTemporal) void navigate('/app', { replace: true });
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await cambiar.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
    } catch {
      // El error se muestra en el resumen inferior.
    }
  });

  return (
    <div className="stack">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Seguridad de cuenta</span>
          <h1 id="cambio-titulo">Cambiar contraseña</h1>
          <p className="page-header__desc">
            Use una contraseña distinta a las anteriores y difícil de adivinar.
          </p>
        </div>
      </header>

      {claveTemporal ? (
        <div className="alert alert--info" role="status">
          <AlertCircleIcon size={18} />
          <div>
            <strong>Está usando la clave temporal de su Boleta de acceso.</strong> Por seguridad, cree una
            contraseña nueva para continuar. Escriba la clave temporal en «Contraseña actual».
          </div>
        </div>
      ) : null}

      <section className="card stack" aria-labelledby="cambio-titulo">
        <div className="alert alert--warning" role="note">
          <AlertTriangleIcon size={18} />
          <div>
            Al guardar, se cerrarán todas las demás sesiones activas de su cuenta. Esta sesión
            permanecerá abierta.
          </div>
        </div>

        <form
          className="stack"
          onSubmit={(event) => {
            void onSubmit(event);
          }}
          noValidate
          style={{ maxWidth: '520px' }}
        >
          {cambiar.error !== null ? (
            <div className="alert alert--error" role="alert">
              <AlertCircleIcon size={18} />
              <div>{cambiar.error.message}</div>
            </div>
          ) : null}

          <Field
            id="cambio-actual"
            label="Contraseña actual"
            required
            {...(errors.currentPassword?.message !== undefined
              ? { error: errors.currentPassword.message }
              : {})}
          >
            <PasswordInput
              id="cambio-actual"
              autoComplete="current-password"
              aria-invalid={errors.currentPassword !== undefined}
              {...register('currentPassword')}
            />
          </Field>

          <Field
            id="cambio-nueva"
            label="Nueva contraseña"
            required
            {...(errors.newPassword?.message !== undefined
              ? { error: errors.newPassword.message }
              : {})}
          >
            <PasswordInput
              id="cambio-nueva"
              autoComplete="new-password"
              aria-invalid={errors.newPassword !== undefined}
              aria-describedby="cambio-requisitos"
              {...register('newPassword')}
            />
          </Field>
          <PasswordRequirements
            valor={watch('newPassword') ?? ''}
            actual={watch('currentPassword') ?? ''}
            id="cambio-requisitos"
          />

          <Field
            id="cambio-confirmar"
            label="Confirmar nueva contraseña"
            required
            {...(errors.confirmPassword?.message !== undefined
              ? { error: errors.confirmPassword.message }
              : {})}
          >
            <PasswordInput
              id="cambio-confirmar"
              autoComplete="new-password"
              aria-invalid={errors.confirmPassword !== undefined}
              {...register('confirmPassword')}
            />
            <PasswordMatch
              nueva={watch('newPassword') ?? ''}
              confirmacion={watch('confirmPassword') ?? ''}
            />
          </Field>

          <div className="row">
            <Button type="submit" loading={isSubmitting || cambiar.isPending}>
              Guardar contraseña
            </Button>
            <Link className="btn btn--secondary" to="/app">
              Cancelar
            </Link>
          </div>
        </form>
      </section>
    </div>
  );
}
