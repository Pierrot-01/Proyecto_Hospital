import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { PasswordSchema, type ChangePasswordRequest } from '@hhrh/contracts';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { asegurarCsrf, authApi } from '../api/auth.api';
import { useToast } from '../../../shared/ui/toast-context';
import { Button } from '../../../shared/ui/button';
import { Field } from '../../../shared/ui/field';
import { AlertCircleIcon, AlertTriangleIcon } from '../../../shared/ui/icons';
import { Input } from '../../../shared/ui/input';

const FormularioCambioSchema = z
  .object({
    currentPassword: PasswordSchema,
    newPassword: PasswordSchema,
    confirmPassword: z.string().min(1, 'Confirme la nueva contraseña.'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Las contraseñas no coinciden.',
  });

type FormularioCambio = z.infer<typeof FormularioCambioSchema>;

export function ChangePasswordPage(): React.JSX.Element {
  const { mostrar } = useToast();

  const {
    register,
    handleSubmit,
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
    onSuccess: () => {
      reset();
      mostrar('Contraseña actualizada', {
        tone: 'success',
        description: 'Las demás sesiones activas fueron cerradas.',
      });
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
        <div className="page-header__actions">
          <Link className="btn btn--secondary btn--sm" to="/app">
            Volver
          </Link>
        </div>
      </header>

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
            <Input
              id="cambio-actual"
              type="password"
              autoComplete="current-password"
              aria-invalid={errors.currentPassword !== undefined}
              {...register('currentPassword')}
            />
          </Field>

          <Field
            id="cambio-nueva"
            label="Nueva contraseña"
            hint="Entre 12 y 128 caracteres."
            required
            {...(errors.newPassword?.message !== undefined
              ? { error: errors.newPassword.message }
              : {})}
          >
            <Input
              id="cambio-nueva"
              type="password"
              autoComplete="new-password"
              aria-invalid={errors.newPassword !== undefined}
              {...register('newPassword')}
            />
          </Field>

          <Field
            id="cambio-confirmar"
            label="Confirmar nueva contraseña"
            required
            {...(errors.confirmPassword?.message !== undefined
              ? { error: errors.confirmPassword.message }
              : {})}
          >
            <Input
              id="cambio-confirmar"
              type="password"
              autoComplete="new-password"
              aria-invalid={errors.confirmPassword !== undefined}
              {...register('confirmPassword')}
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
