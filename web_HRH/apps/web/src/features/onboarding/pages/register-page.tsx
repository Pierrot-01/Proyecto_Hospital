import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { SelfRegisterRequestSchema, type SelfRegisterRequest } from '@hhrh/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { HOSPITAL } from '../../../shared/config/hospital';
import { ApiError } from '../../../shared/lib/http-client';
import { Button } from '../../../shared/ui/button';
import { Field } from '../../../shared/ui/field';
import { AlertCircleIcon, CheckCircleIcon, CheckIcon, HospitalMarkIcon } from '../../../shared/ui/icons';
import { Input } from '../../../shared/ui/input';
import { onboardingApi } from '../api/onboarding.api';
import { hoyPeru, propsCelular, propsCorreo, propsDocumento, propsNombre } from '../lib/limites-registro';

const PASOS = [
  'Complete sus datos tal como figuran en su DNI.',
  'Le enviaremos un correo para crear su contraseña.',
  'Ya puede reservar citas. Para ver resultados, verifique su identidad desde el portal o en ventanilla.',
];

/** Spec 008 · HU-R3: autorregistro web (nivel N1, solo citas). */
export function RegisterPage(): React.JSX.Element {
  const [mensaje, setMensaje] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SelfRegisterRequest>({
    resolver: zodResolver(SelfRegisterRequestSchema),
    defaultValues: { documentType: 'DNI', phone: null },
  });

  const registro = useMutation<{ message: string }, Error, SelfRegisterRequest>({
    mutationFn: (values) => onboardingApi.autorregistro(values),
    onSuccess: (res) => setMensaje(res.message),
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await registro.mutateAsync({ ...values, phone: values.phone ? values.phone : null });
    } catch {
      // El error se muestra con registro.error.
    }
  });

  const error = registro.error instanceof ApiError ? registro.error.message : registro.error ? 'No se pudo completar el registro. Intente nuevamente.' : null;
  const err = (campo: keyof SelfRegisterRequest) =>
    errors[campo]?.message !== undefined ? { error: String(errors[campo]?.message) } : {};

  return (
    <div className="auth-shell">
      <aside className="auth-hero">
        <div className="auth-hero__brand">
          <span className="auth-hero__badge" aria-hidden="true">
            <HospitalMarkIcon size={22} />
          </span>
          <div>
            <div className="auth-hero__org">{HOSPITAL.nombre}</div>
            <div className="auth-hero__sub">Crear cuenta de paciente</div>
          </div>
        </div>

        <div className="auth-hero__body">
          <h1>Cree su cuenta y reserve citas desde casa</h1>
          <ul className="auth-hero__list">
            {PASOS.map((p) => (
              <li key={p}>
                <span className="auth-hero__check" aria-hidden="true">
                  <CheckIcon size={14} />
                </span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>

        <Link to="/" className="auth-hero__back">
          ← Volver a la presentación del hospital
        </Link>
      </aside>

      <main className="auth-main">
        <section className="auth-card auth-card--wide" aria-labelledby="registro-titulo">
          <div className="auth-card__header">
            <h2 id="registro-titulo" style={{ marginBottom: 'var(--space-1)' }}>
              Crear cuenta
            </h2>
            <p className="auth-card__hint">
              ¿Ya tiene cuenta? <Link to="/login">Inicie sesión</Link>
            </p>
          </div>

          {mensaje ? (
            <div className="stack">
              <div className="alert alert--success" role="status">
                <CheckCircleIcon size={18} />
                <div>
                  <p style={{ margin: 0, fontWeight: 700 }}>Solicitud recibida</p>
                  <p style={{ margin: 'var(--space-1) 0 0' }}>{mensaje}</p>
                </div>
              </div>
              <Link to="/login" className="btn btn--primary btn--full">
                Ir a iniciar sesión
              </Link>
            </div>
          ) : (
            <form className="stack" onSubmit={(e) => void onSubmit(e)} noValidate>
              {error ? (
                <div className="alert alert--error" role="alert">
                  <AlertCircleIcon size={18} />
                  <p style={{ margin: 0 }}>{error}</p>
                </div>
              ) : null}

              <div className="form-grid">
                <Field id="reg-tipo" label="Tipo de documento" required>
                  <select id="reg-tipo" className="select" {...register('documentType')}>
                    <option value="DNI">DNI</option>
                    <option value="CE">Carné de extranjería</option>
                    <option value="PASAPORTE">Pasaporte</option>
                  </select>
                </Field>
                <Field id="reg-numero" label="Número de documento" required {...err('documentNumber')}>
                  <Input id="reg-numero" {...propsDocumento(watch('documentType'))} autoComplete="off" aria-invalid={errors.documentNumber !== undefined} {...register('documentNumber')} />
                </Field>
                <Field id="reg-emision" label="Fecha de emisión del documento" hint="Figura en su DNI. Sirve para validar que el documento es suyo." required {...err('documentIssueDate')}>
                  <Input id="reg-emision" type="date" max={hoyPeru()} aria-invalid={errors.documentIssueDate !== undefined} {...register('documentIssueDate')} />
                </Field>
                <Field id="reg-nacimiento" label="Fecha de nacimiento" required {...err('birthDate')}>
                  <Input id="reg-nacimiento" type="date" max={hoyPeru()} autoComplete="bday" aria-invalid={errors.birthDate !== undefined} {...register('birthDate')} />
                </Field>
                <Field id="reg-nombres" label="Nombres" required {...err('firstName')}>
                  <Input id="reg-nombres" {...propsNombre} autoComplete="given-name" aria-invalid={errors.firstName !== undefined} {...register('firstName')} />
                </Field>
                <Field id="reg-apellidos" label="Apellidos" required {...err('lastName')}>
                  <Input id="reg-apellidos" {...propsNombre} autoComplete="family-name" aria-invalid={errors.lastName !== undefined} {...register('lastName')} />
                </Field>
                <Field id="reg-correo" label="Correo electrónico" hint="Aquí recibirá el enlace para crear su contraseña." required {...err('email')}>
                  <Input id="reg-correo" type="email" {...propsCorreo} autoComplete="email" aria-invalid={errors.email !== undefined} {...register('email')} />
                </Field>
                <Field id="reg-telefono" label="Celular (opcional)" hint="9 dígitos, empieza con 9." {...err('phone')}>
                  <Input id="reg-telefono" type="tel" {...propsCelular} autoComplete="tel" {...register('phone')} />
                </Field>
              </div>

              <p className="small" style={{ margin: 0, color: 'var(--color-text-muted)' }}>
                Sus datos están protegidos por la Ley N.° 29733. Con esta cuenta podrá reservar citas; los
                resultados clínicos se habilitan cuando verifique su identidad.
              </p>

              <Button type="submit" className="btn--full" loading={isSubmitting || registro.isPending}>
                Crear cuenta
              </Button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
