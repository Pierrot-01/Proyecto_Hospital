import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyRequest } from 'fastify';
import { LaboratoryController } from '../../../src/modules/diagnostics/presentation/controllers/laboratory.controller';
import { ImagingController } from '../../../src/modules/diagnostics/presentation/controllers/imaging.controller';
import type { UsuarioAutenticado } from '../../../src/modules/identity/presentation/types/authenticated-user';
import type { CargarResultadoLaboratorioUseCase } from '../../../src/modules/diagnostics/application/use-cases/cargar-resultado-laboratorio.usecase';
import type { CargarEstudioImagenesUseCase } from '../../../src/modules/diagnostics/application/use-cases/cargar-estudio-imagenes.usecase';
import type { RectificarResultadoDiagnosticoUseCase } from '../../../src/modules/diagnostics/application/use-cases/rectificar-resultado.usecase';

interface MockMultipartArchivo {
  fieldname: string;
  filename: string;
  mimetype: string;
  buffer: Buffer;
  truncated?: boolean;
}

function crearMultipartRequest(
  campos: Record<string, string>,
  archivos: MockMultipartArchivo[],
  esMultipart = true,
): FastifyRequest {
  async function* generarPartes(): AsyncGenerator<Record<string, unknown>, void, unknown> {
    for (const [fieldname, value] of Object.entries(campos)) {
      yield {
        type: 'field',
        fieldname,
        value,
        mimetype: 'text/plain',
        encoding: '7bit',
        fieldnameTruncated: false,
        valueTruncated: false,
        fields: {},
      };
    }

    for (const archivo of archivos) {
      // Dividir en múltiples chunks para verificar cálculo streaming de SHA-256
      const mitad = Math.max(1, Math.floor(archivo.buffer.length / 2));
      const chunks =
        archivo.buffer.length > 1
          ? [archivo.buffer.subarray(0, mitad), archivo.buffer.subarray(mitad)]
          : [archivo.buffer];
      const stream = Readable.from(chunks) as Readable & { truncated?: boolean };
      stream.truncated = archivo.truncated ?? false;

      yield {
        type: 'file',
        fieldname: archivo.fieldname,
        filename: archivo.filename,
        mimetype: archivo.mimetype,
        encoding: '7bit',
        file: stream,
        toBuffer: () => Promise.resolve(archivo.buffer),
        fields: {},
      };
    }
  }

  return {
    ip: '192.168.1.50',
    isMultipart: () => esMultipart,
    parts: () => generarPartes(),
  } as unknown as FastifyRequest;
}

describe('LaboratoryController & ImagingController — Streaming @fastify/multipart', () => {
  let labController: LaboratoryController;
  let imgController: ImagingController;
  let mockLabUseCase: Partial<CargarResultadoLaboratorioUseCase>;
  let mockImgUseCase: Partial<CargarEstudioImagenesUseCase>;
  let mockRectifyUseCase: Partial<RectificarResultadoDiagnosticoUseCase>;

  const usuarioLab: UsuarioAutenticado = {
    id: 'user-tech-lab-1',
    roles: ['LABORATORIO'],
    permissions: [],
    sessionId: 'session-1',
  };

  const usuarioImg: UsuarioAutenticado = {
    id: 'user-tech-img-1',
    roles: ['IMAGENES'],
    permissions: [],
    sessionId: 'session-2',
  };

  const validPdfBuffer = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
  const validPngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);

  beforeEach(() => {
    mockLabUseCase = {
      ejecutar: vi.fn(() =>
        Promise.resolve({
          id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
          status: 'PENDIENTE_VALIDACION' as const,
          hashSha256: createHash('sha256').update(validPdfBuffer).digest('hex'),
          version: 1,
        }),
      ),
    };

    mockImgUseCase = {
      ejecutar: vi.fn(() =>
        Promise.resolve({
          id: 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22',
          status: 'PENDIENTE_VALIDACION' as const,
          hashSha256: createHash('sha256').update(validPdfBuffer).digest('hex'),
          version: 1,
          assetsCount: 1,
        }),
      ),
    };

    mockRectifyUseCase = {
      ejecutar: vi.fn(() =>
        Promise.resolve({
          id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
          status: 'PENDIENTE_VALIDACION' as const,
          hashSha256: createHash('sha256').update(validPdfBuffer).digest('hex'),
          version: 2,
        }),
      ),
    };

    const mockListServiceUseCase = {
      ejecutar: vi.fn(() => Promise.resolve([])),
    };

    labController = new LaboratoryController(
      mockLabUseCase as CargarResultadoLaboratorioUseCase,
      mockRectifyUseCase as RectificarResultadoDiagnosticoUseCase,
      mockListServiceUseCase as unknown as ConstructorParameters<typeof LaboratoryController>[2],
    );
    imgController = new ImagingController(
      mockImgUseCase as CargarEstudioImagenesUseCase,
      mockRectifyUseCase as RectificarResultadoDiagnosticoUseCase,
      mockListServiceUseCase as unknown as ConstructorParameters<typeof ImagingController>[2],
    );
  });

  describe('LaboratoryController', () => {
    it('acepta carga multipart/form-data válida calculando SHA-256 en streaming', async () => {
      const req = crearMultipartRequest(
        {
          patientDocument: '12345678',
          area: 'BIOQUIMICA',
          examCode: 'GLU-01',
          examName: 'Glucosa Basal',
        },
        [
          {
            fieldname: 'file',
            filename: 'glucosa.pdf',
            mimetype: 'application/pdf',
            buffer: validPdfBuffer,
          },
        ],
      );

      const res = await labController.cargarResultado(usuarioLab, req);
      expect(res.version).toBe(1);
      expect(mockLabUseCase.ejecutar).toHaveBeenCalledWith(
        expect.objectContaining({ patientDocument: '12345678', examCode: 'GLU-01' }),
        validPdfBuffer,
        'glucosa.pdf',
        usuarioLab.id,
        '192.168.1.50',
        createHash('sha256').update(validPdfBuffer).digest('hex'),
      );
    });

    it('rechaza con 415 solicitudes que no utilicen transporte multipart/form-data', async () => {
      const reqJson = crearMultipartRequest({}, [], false);
      await expect(labController.cargarResultado(usuarioLab, reqJson)).rejects.toMatchObject({
        status: 415,
        message: expect.stringContaining('multipart/form-data'),
      });
    });

    it('rechaza la solicitud con 422 si falta el archivo PDF multipart', async () => {
      const req = crearMultipartRequest(
        {
          patientDocument: '12345678',
          area: 'BIOQUIMICA',
          examCode: 'GLU-01',
          examName: 'Glucosa Basal',
        },
        [],
      );

      await expect(labController.cargarResultado(usuarioLab, req)).rejects.toMatchObject({
        status: 422,
        message: expect.stringContaining('El archivo PDF del resultado de laboratorio es obligatorio'),
      });
      expect(mockLabUseCase.ejecutar).not.toHaveBeenCalled();
    });

    it('rechaza la solicitud con 415 si el archivo no inicia con cabecera %PDF', async () => {
      const req = crearMultipartRequest(
        {
          patientDocument: '12345678',
          area: 'BIOQUIMICA',
          examCode: 'GLU-01',
          examName: 'Glucosa Basal',
        },
        [
          {
            fieldname: 'file',
            filename: 'falso.pdf',
            mimetype: 'application/pdf',
            buffer: Buffer.from('NOT_A_PDF_FILE_HEADER'),
          },
        ],
      );

      await expect(labController.cargarResultado(usuarioLab, req)).rejects.toMatchObject({
        status: 415,
        message: expect.stringContaining('no corresponde a un documento PDF válido'),
      });
      expect(mockLabUseCase.ejecutar).not.toHaveBeenCalled();
    });

    it('rechaza la solicitud con 413 si el archivo supera los 10 MB', async () => {
      const bigBuffer = Buffer.alloc(10 * 1024 * 1024 + 1);
      bigBuffer.write('%PDF');

      const req = crearMultipartRequest(
        {
          patientDocument: '12345678',
          area: 'BIOQUIMICA',
          examCode: 'GLU-01',
          examName: 'Glucosa Basal',
        },
        [
          {
            fieldname: 'file',
            filename: 'pesado.pdf',
            mimetype: 'application/pdf',
            buffer: bigBuffer,
          },
        ],
      );

      await expect(labController.cargarResultado(usuarioLab, req)).rejects.toMatchObject({
        status: 413,
        message: expect.stringContaining('excede el tamaño máximo permitido de 10 MB'),
      });
      expect(mockLabUseCase.ejecutar).not.toHaveBeenCalled();
    });

    it('exige expectedVersion válido al rectificar archivo en PUT /results/:id/file', async () => {
      const reqSinVersion = crearMultipartRequest(
        {},
        [
          {
            fieldname: 'file',
            filename: 'corregido.pdf',
            mimetype: 'application/pdf',
            buffer: validPdfBuffer,
          },
        ],
      );

      await expect(
        labController.rectificarArchivo('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', usuarioLab, reqSinVersion),
      ).rejects.toMatchObject({ status: 422 });

      const reqConVersion = crearMultipartRequest(
        { expectedVersion: '1' },
        [
          {
            fieldname: 'file',
            filename: 'corregido.pdf',
            mimetype: 'application/pdf',
            buffer: validPdfBuffer,
          },
        ],
      );

      const res = await labController.rectificarArchivo(
        'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        usuarioLab,
        reqConVersion,
      );
      expect(res.version).toBe(2);
      expect(mockRectifyUseCase.ejecutar).toHaveBeenCalledWith(
        expect.objectContaining({
          resultId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
          expectedVersion: 1,
        }),
      );
    });
  });

  describe('ImagingController', () => {
    it('acepta carga multipart con informe PDF y placas PNG válidas', async () => {
      const req = crearMultipartRequest(
        {
          patientDocument: '12345678',
          modality: 'RAYOS_X',
          studyCode: 'RX-01',
          studyName: 'Radiografía de Tórax',
        },
        [
          {
            fieldname: 'report',
            filename: 'informe.pdf',
            mimetype: 'application/pdf',
            buffer: validPdfBuffer,
          },
          {
            fieldname: 'images',
            filename: 'placa1.png',
            mimetype: 'image/png',
            buffer: validPngBuffer,
          },
        ],
      );

      const res = await imgController.cargarEstudio(usuarioImg, req);
      expect(res.assetsCount).toBe(1);
      expect(mockImgUseCase.ejecutar).toHaveBeenCalledTimes(1);
    });

    it('rechaza la solicitud con 422 si falta el informe radiológico multipart "report"', async () => {
      const req = crearMultipartRequest(
        {
          patientDocument: '12345678',
          modality: 'RAYOS_X',
          studyCode: 'RX-01',
          studyName: 'Radiografía de Tórax',
        },
        [],
      );

      await expect(imgController.cargarEstudio(usuarioImg, req)).rejects.toMatchObject({
        status: 422,
        message: expect.stringContaining('El informe radiológico en formato PDF es obligatorio'),
      });
      expect(mockImgUseCase.ejecutar).not.toHaveBeenCalled();
    });

    it('rechaza con 422 si se adjuntan más de 3 imágenes clave', async () => {
      const imgPart = (n: number): MockMultipartArchivo => ({
        fieldname: 'images',
        filename: `${n}.png`,
        mimetype: 'image/png',
        buffer: validPngBuffer,
      });

      const req = crearMultipartRequest(
        {
          patientDocument: '12345678',
          modality: 'RAYOS_X',
          studyCode: 'RX-01',
          studyName: 'Radiografía de Tórax',
        },
        [
          {
            fieldname: 'report',
            filename: 'informe.pdf',
            mimetype: 'application/pdf',
            buffer: validPdfBuffer,
          },
          imgPart(1),
          imgPart(2),
          imgPart(3),
          imgPart(4),
        ],
      );

      await expect(imgController.cargarEstudio(usuarioImg, req)).rejects.toMatchObject({
        status: 422,
        message: expect.stringContaining('no puede contener más de 3 imágenes'),
      });
      expect(mockImgUseCase.ejecutar).not.toHaveBeenCalled();
    });

    it('rechaza con 415 una imagen con bytes binarios inválidos que no corresponden a JPEG ni PNG', async () => {
      const req = crearMultipartRequest(
        {
          patientDocument: '12345678',
          modality: 'RAYOS_X',
          studyCode: 'RX-01',
          studyName: 'Radiografía de Tórax',
        },
        [
          {
            fieldname: 'report',
            filename: 'informe.pdf',
            mimetype: 'application/pdf',
            buffer: validPdfBuffer,
          },
          {
            fieldname: 'images',
            filename: 'corrupted.jpg',
            mimetype: 'image/jpeg',
            buffer: Buffer.from('TEXT_FILE_DISGUISED_AS_IMAGE'),
          },
        ],
      );

      await expect(imgController.cargarEstudio(usuarioImg, req)).rejects.toMatchObject({
        status: 415,
        message: expect.stringContaining('no contiene una firma binaria válida de JPEG o PNG'),
      });
      expect(mockImgUseCase.ejecutar).not.toHaveBeenCalled();
    });
  });
});
