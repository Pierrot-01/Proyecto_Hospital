import { describe, expect, it } from 'vitest';
import { ResultadoDiagnostico } from '../../../src/modules/diagnostics/domain/entities/resultado-diagnostico';
import { EstudioAsset } from '../../../src/modules/diagnostics/domain/entities/estudio-asset';
import { PoliticaAccesoResultado } from '../../../src/modules/diagnostics/domain/policies/politica-acceso-resultado';

describe('Diagnostics Domain Entities & Policies', () => {
  const resultadoBaseProps = {
    id: 'res-uuid-1',
    pacienteId: 'patient-uuid-1',
    tipoServicio: 'LABORATORIO' as const,
    areaOModalidad: 'Hematología',
    codigoExamen: 'HEM-001',
    nombreExamen: 'Hemograma Completo',
    estado: 'PENDIENTE_VALIDACION' as const,
    usuarioCargaId: 'user-lab-1',
    archivoInforme: {
      claveMinio: 'lab/patient-uuid-1/res-uuid-1.pdf',
      nombreArchivo: 'hemograma.pdf',
      mimeType: 'application/pdf',
      tamanioBytes: 102400,
      hashSha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90',
    },
  };

  describe('ResultadoDiagnostico Entity', () => {
    it('debe crearse en estado PENDIENTE_VALIDACION y bloquear la descarga para pacientes', () => {
      const res = new ResultadoDiagnostico(resultadoBaseProps);
      expect(res.estado).toBe('PENDIENTE_VALIDACION');
      expect(res.puedeDescargarsePorPaciente()).toBe(false);
    });

    it('debe validar y sellar criptográficamente el informe generando HMAC y QR', () => {
      const res = new ResultadoDiagnostico(resultadoBaseProps);
      res.validar('doc-uuid-1', 'CMP-45812', 'test-secret-key-32-chars-length!!');

      expect(res.estado).toBe('VALIDADO');
      expect(res.medicoValidadorId).toBe('doc-uuid-1');
      expect(res.validadoEn).toBeInstanceOf(Date);
      expect(res.firmaHmac).toBeDefined();
      expect(res.firmaHmac?.length).toBe(64); // sha256 hex length
      expect(res.qrPayload).toBe(
        `HHRH|DOC|res-uuid-1|CMP-45812|a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90`,
      );
      expect(res.puedeDescargarsePorPaciente()).toBe(true);
      expect(res.version).toBe(2);
    });

    it('debe verificar la integridad criptográfica con verificarIntegridad()', () => {
      const res = new ResultadoDiagnostico(resultadoBaseProps);
      const secret = 'clinical-secret-key-32-chars-min!';
      res.validar('doc-uuid-1', 'CMP-45812', secret);

      expect(res.verificarIntegridad(secret)).toBe(true);
      expect(res.verificarIntegridad('wrong-secret-key-32-characters!!')).toBe(false);
    });

    it('debe rechazar validar si la clave secreta tiene menos de 32 caracteres o falta CMP', () => {
      const res = new ResultadoDiagnostico(resultadoBaseProps);
      expect(() => res.validar('doc-uuid-1', 'CMP-45812', 'corta')).toThrow(
        'La clave secreta para la firma HMAC debe tener al menos 32 caracteres.',
      );
      expect(() => res.validar('doc-uuid-1', '', 'clinical-secret-key-32-chars-min!')).toThrow(
        'El número de colegiatura médica (CMP) es obligatorio',
      );
      expect(() =>
        res.validar('doc-uuid-1', 'CMP-UNKNOWN', 'clinical-secret-key-32-chars-min!'),
      ).toThrow('El número de colegiatura médica (CMP) es obligatorio');
    });

    it('debe impedir modificar o volver a validar un estudio ya validado (Inmutabilidad pericial)', () => {
      const res = new ResultadoDiagnostico(resultadoBaseProps);
      const secret = 'test-secret-key-32-chars-length!!';
      res.validar('doc-uuid-1', 'CMP-45812', secret);

      expect(() => res.validar('doc-uuid-2', 'CMP-99999', secret)).toThrow(
        'El estudio ya se encuentra validado y sellado criptográficamente.',
      );
      expect(() => res.rechazar('Motivo posterior de error', 'doc-uuid-2')).toThrow(
        'No se puede rechazar un estudio que ya fue previamente validado',
      );
    });

    it('debe rechazar el estudio si el médico ingresa un motivo técnico válido (>= 10 caracteres)', () => {
      const res = new ResultadoDiagnostico(resultadoBaseProps);
      res.rechazar('Muestra con hemólisis que altera el recuento de plaquetas', 'doc-uuid-1');

      expect(res.estado).toBe('RECHAZADO');
      expect(res.motivoRechazo).toBe('Muestra con hemólisis que altera el recuento de plaquetas');
      expect(res.puedeDescargarsePorPaciente()).toBe(false);
    });

    it('debe fallar si se intenta rechazar sin motivo o con menos de 10 caracteres', () => {
      const res = new ResultadoDiagnostico(resultadoBaseProps);
      expect(() => res.rechazar('error', 'doc-uuid-1')).toThrow(
        'El motivo de observación técnica debe tener al menos 10 caracteres.',
      );
    });

    it('debe permitir rectificar el archivo en PENDIENTE_VALIDACION o RECHAZADO y bloquearlo en VALIDADO', () => {
      const res = new ResultadoDiagnostico(resultadoBaseProps);
      res.rechazar('Muestra coagulada, repetir procesamiento', 'doc-uuid-1');
      expect(res.estado).toBe('RECHAZADO');

      const nuevoInforme = {
        claveMinio: 'lab/patient-uuid-1/res-uuid-1-v3.pdf',
        nombreArchivo: 'hemograma-corregido.pdf',
        mimeType: 'application/pdf',
        tamanioBytes: 120000,
        hashSha256: 'b'.repeat(64),
      };

      const previo = res.rectificarInforme(nuevoInforme, 'user-lab-2');
      expect(previo.estadoAnterior).toBe('RECHAZADO');
      expect(previo.motivoRechazoPrevio).toBe('Muestra coagulada, repetir procesamiento');
      expect(previo.claveMinioAnterior).toBe('lab/patient-uuid-1/res-uuid-1.pdf');
      expect(res.estado).toBe('PENDIENTE_VALIDACION');
      expect(res.motivoRechazo).toBe('Muestra coagulada, repetir procesamiento');
      expect(res.medicoValidadorId).toBeNull();
      expect(res.archivoInforme.hashSha256).toBe('b'.repeat(64));

      res.validar('doc-uuid-1', 'CMP-45812', 'test-secret-key-32-chars-length!!');
      expect(res.motivoRechazo).toBeNull();
      expect(() => res.rectificarInforme(nuevoInforme, 'user-lab-2')).toThrow(
        'No se puede modificar ni reemplazar un estudio que ya fue validado',
      );
    });
  });

  describe('EstudioAsset Entity', () => {
    it('debe validar formato JPEG/PNG y tamaño menor a 5 MB', () => {
      const asset = new EstudioAsset({
        id: 'asset-1',
        resultId: 'res-uuid-1',
        fileKey: 'imaging/p-1/r-1/asset-1.png',
        fileName: 'torax.png',
        mimeType: 'image/png',
        sizeBytes: 2 * 1024 * 1024,
        hashSha256: 'hash1234567890abcdef',
        assetOrder: 1,
      });

      expect(asset.id).toBe('asset-1');
      expect(asset.mimeType).toBe('image/png');
    });

    it('debe rechazar formatos no permitidos (ej. PDF o TIFF como imagen clave)', () => {
      expect(
        () =>
          new EstudioAsset({
            id: 'asset-1',
            resultId: 'res-uuid-1',
            fileKey: 'imaging/p-1/r-1/asset-1.pdf',
            fileName: 'doc.pdf',
            mimeType: 'application/pdf',
            sizeBytes: 1024,
            hashSha256: 'hash1234567890abcdef',
            assetOrder: 1,
          }),
      ).toThrow('Formato de imagen no soportado. Se requiere JPEG o PNG.');
    });

    it('debe rechazar imágenes que superen los 5 MB', () => {
      expect(
        () =>
          new EstudioAsset({
            id: 'asset-1',
            resultId: 'res-uuid-1',
            fileKey: 'imaging/p-1/r-1/asset-1.png',
            fileName: 'pesado.png',
            mimeType: 'image/png',
            sizeBytes: 6 * 1024 * 1024,
            hashSha256: 'hash1234567890abcdef',
            assetOrder: 1,
          }),
      ).toThrow('supera el límite máximo permitido de 5 MB');
    });
  });

  describe('PoliticaAccesoResultado', () => {
    const resValidado = new ResultadoDiagnostico(resultadoBaseProps);
    resValidado.validar('doc-1', 'CMP-1234', 'test-secret-key-32-chars-length!!');

    const resPendiente = new ResultadoDiagnostico(resultadoBaseProps);

    it('debe permitir la descarga al paciente titular de un resultado VALIDADO', () => {
      const acceso = PoliticaAccesoResultado.puedeDescargar({
        resultado: resValidado,
        actorUserId: 'user-paciente-1',
        actorRoles: ['PACIENTE'],
        patientUserId: 'user-paciente-1',
        esRepresentanteActivoConAlcance: false,
      });

      expect(acceso.permitido).toBe(true);
    });

    it('debe denegar la descarga al paciente titular si el resultado está PENDIENTE_VALIDACION', () => {
      const acceso = PoliticaAccesoResultado.puedeDescargar({
        resultado: resPendiente,
        actorUserId: 'user-paciente-1',
        actorRoles: ['PACIENTE'],
        patientUserId: 'user-paciente-1',
        esRepresentanteActivoConAlcance: false,
      });

      expect(acceso.permitido).toBe(false);
      expect(acceso.razon).toContain('se encuentra en proceso de validación facultativa');
    });

    it('debe denegar acceso si el usuario no es titular ni representante', () => {
      const acceso = PoliticaAccesoResultado.puedeDescargar({
        resultado: resValidado,
        actorUserId: 'user-extrano',
        actorRoles: ['PACIENTE'],
        patientUserId: 'user-paciente-1',
        esRepresentanteActivoConAlcance: false,
      });

      expect(acceso.permitido).toBe(false);
      expect(acceso.razon).toContain('No tiene autorización ni vínculo legal vigente');
    });

    it('debe denegar acceso si el paciente no tiene cuenta asociada (patientUserId === null)', () => {
      const acceso = PoliticaAccesoResultado.puedeDescargar({
        resultado: resValidado,
        actorUserId: 'user-extrano',
        actorRoles: ['PACIENTE'],
        patientUserId: null,
        esRepresentanteActivoConAlcance: false,
      });

      expect(acceso.permitido).toBe(false);
    });

    it('debe permitir acceso al personal clínico validador incluso si está pendiente', () => {
      const acceso = PoliticaAccesoResultado.puedeDescargar({
        resultado: resPendiente,
        actorUserId: 'user-medico',
        actorRoles: ['MEDICO'],
        patientUserId: 'user-paciente-1',
        esRepresentanteActivoConAlcance: false,
      });

      expect(acceso.permitido).toBe(true);
    });

    it('debe denegar acceso clínico a AUDITOR, ADMINISTRADOR y AGENTE_ADMISION (separación RBAC)', () => {
      for (const rolNoClinico of ['AUDITOR', 'ADMINISTRADOR', 'AGENTE_ADMISION']) {
        const acceso = PoliticaAccesoResultado.puedeDescargar({
          resultado: resValidado,
          actorUserId: `user-${rolNoClinico.toLowerCase()}`,
          actorRoles: [rolNoClinico],
          patientUserId: 'user-paciente-1',
          esRepresentanteActivoConAlcance: false,
        });
        expect(acceso.permitido).toBe(false);
        expect(PoliticaAccesoResultado.puedeVer({
          resultado: resValidado,
          actorUserId: `user-${rolNoClinico.toLowerCase()}`,
          actorRoles: [rolNoClinico],
          patientUserId: 'user-paciente-1',
          esRepresentanteActivoConAlcance: false,
        })).toBe(false);
      }
    });
  });
});
