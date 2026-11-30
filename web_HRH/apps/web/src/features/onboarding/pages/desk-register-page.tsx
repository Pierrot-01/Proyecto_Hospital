import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import {
  RegisterPatientAtDeskRequestSchema,
  type RegisterPatientAtDeskRequest,
  type RegisterPatientAtDeskResponse,
} from '@hhrh/contracts';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { HOSPITAL } from '../../../shared/config/hospital';
import { ApiError } from '../../../shared/lib/http-client';
import { Button } from '../../../shared/ui/button';
import { Field } from '../../../shared/ui/field';
import { AlertCircleIcon, CheckCircleIcon, PrinterIcon } from '../../../shared/ui/icons';
import { Input } from '../../../shared/ui/input';
import { onboardingApi } from '../api/onboarding.api';
import { hoyPeru, propsCelular, propsCorreo, propsDocumento, propsNombre } from '../lib/limites-registro';

/** Spec 008 · HU-R1 y HU-R2: registro en ventanilla y Boleta de acceso con clave temporal. */
export function DeskRegisterPage(): React.JSX.Element {
  const [resultado, setResultado] = useState<RegisterPatientAtDeskResponse | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterPatientAtDeskRequest>({
    resolver: zodResolver(RegisterPatientAtDeskRequestSchema),
    defaultValues: { documentType: 'DNI', email: null, phone: null },
  });

  const registrar = useMutation({
    mutationFn: (values: RegisterPatientAtDeskRequest) => onboardingApi.registrarEnVentanilla(values),
    onSuccess: (res) => setResultado(res),
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await registrar.mutateAsync({
        ...values,
        email: values.email ? values.email : null,
        phone: values.phone ? values.phone : null,
      });
    } catch {
      // Se muestra con registrar.error.
    }
  });

  const error = registrar.error instanceof ApiError ? registrar.error.message : registrar.error ? 'No se pudo registrar al paciente.' : null;
  const err = (campo: keyof RegisterPatientAtDeskRequest) =>
    errors[campo]?.message !== undefined ? { error: String(errors[campo]?.message) } : {};

  const nuevo = (): void => {
    setResultado(null);
    registrar.reset();
    reset({ documentType: 'DNI', email: null, phone: null });
  };

  return (
    <div className="stack stack--lg">
      <header className="page-header no-print" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">Admisión · Ventanilla</span>
          <h1>Registrar paciente</h1>
          <p className="page-header__desc">
            Verifique el DNI del paciente en persona antes de registrarlo. La cuenta queda verificada y
            recibe una clave temporal que deberá cambiar al ingresar por primera vez.
          </p>
        </div>
      </header>

      {resultado ? (
        <section className="stack" aria-labelledby="boleta-titulo">
          <div className="alert alert--success no-print" role="status">
            <CheckCircleIcon size={20} />
            <div>
              {resultado.alreadyRegistered
                ? resultado.temporaryPassword
                  ? 'El paciente ya tenía cuenta: se verificó su identidad y se emitió una nueva clave temporal.'
                  : 'El paciente ya tenía cuenta: su identidad quedó verificada. Puede ingresar con su contraseña actual.'
                : 'Cuenta creada y verificada. Entregue la boleta al paciente.'}
            </div>
          </div>

          {resultado.temporaryPassword ? (
            <article className="boleta-acceso" aria-labelledby="boleta-titulo">
              <header className="boleta-acceso__head">
                <strong>{HOSPITAL.nombre}</strong>
                <span>{HOSPITAL.eponimo}</span>
              </header>
              <h2 id="boleta-titulo">Boleta de acceso al portal</h2>
              <dl className="boleta-acceso__datos">
                <dt>Paciente</dt>
                <dd>{resultado.fullName}</dd>
                <dt>Usuario ({resultado.documentType})</dt>
                <dd className="boleta-acceso__mono">{resultado.documentNumber}</dd>
                <dt>Clave temporal</dt>
                <dd className="boleta-acceso__mono boleta-acceso__clave">{resultado.temporaryPassword}</dd>
                <dt>Válida hasta</dt>
                <dd>{new Date(resultado.temporaryPasswordExpiresAt!).toLocaleString('es-PE')}</dd>
              </dl>
              <ol className="boleta-acceso__pasos">
                <li>Ingrese a {window.location.origin} y elija «Ingresar al portal».</li>
                <li>Use su número de documento y la clave temporal.</li>
                <li>El sistema le pedirá crear una contraseña nueva, solo conocida por usted.</li>
              </ol>
              <p className="boleta-acceso__nota">
                No comparta esta boleta. Citas: {HOSPITAL.telefonoCitas}.
              </p>
            </article>
          ) : null}

          <div className="row no-print">
            {resultado.temporaryPassword ? (
              <Button type="button" onClick={() => window.print()}>
                <PrinterIcon size={16} /> Imprimir boleta
              </Button>
            ) : null}
            <Button type="button" variant="secondary" onClick={nuevo}>
              Registrar otro paciente
            </Button>
          </div>
        </section>
      ) : (
        <form className="card stack" onSubmit={(e) => void onSubmit(e)} noValidate>
          {error ? (
            <div className="alert alert--error" role="alert">
              <AlertCircleIcon size={18} />
              <p style={{ margin: 0 }}>{error}</p>
            </div>
          ) : null}
          <div className="form-grid">
            <Field id="dsk-tipo" label="Tipo de documento" required>
              <select id="dsk-tipo" className="select" {...register('documentType')}>
                <option value="DNI">DNI</option>
                <option value="CE">Carné de extranjería</option>
                <option value="PASAPORTE">Pasaporte</option>
              </select>
            </Field>
            <Field id="dsk-numero" label="Número de documento" required {...err('documentNumber')}>
              <Input id="dsk-numero" {...propsDocumento(watch('documentType'))} autoComplete="off" aria-invalid={errors.documentNumber !== undefined} {...register('documentNumber')} />
            </Field>
            <Field id="dsk-nombres" label="Nombres" required {...err('firstName')}>
              <Input id="dsk-nombres" {...propsNombre} aria-invalid={errors.firstName !== undefined} {...register('firstName')} />
            </Field>
            <Field id="dsk-apellidos" label="Apellidos" required {...err('lastName')}>
              <Input id="dsk-apellidos" {...propsNombre} aria-invalid={errors.lastName !== undefined} {...register('lastName')} />
            </Field>
            <Field id="dsk-nacimiento" label="Fecha de nacimiento" required {...err('birthDate')}>
              <Input id="dsk-nacimiento" type="date" max={hoyPeru()} aria-invalid={errors.birthDate !== undefined} {...register('birthDate')} />
            </Field>
            <Field id="dsk-correo" label="Correo electrónico (opcional)" {...err('email')}>
              <Input id="dsk-correo" type="email" {...propsCorreo} {...register('email')} />
            </Field>
            <Field id="dsk-telefono" label="Celular (opcional)" {...err('phone')}>
              <Input id="dsk-telefono" type="tel" {...propsCelular} placeholder="9XXXXXXXX" {...register('phone')} />
            </Field>
          </div>
          <div className="row">
            <Button type="submit" loading={isSubmitting || registrar.isPending}>
              Registrar y emitir boleta
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
