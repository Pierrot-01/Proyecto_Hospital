import { createHash } from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';

export const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGES_COUNT = 3;

export interface ArchivoClinicoProcesado {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  sha256Hex: string;
}

function esCabeceraPdf(buf: Buffer): boolean {
  return buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === '%PDF';
}

function esCabeceraJpeg(buf: Buffer): boolean {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

function esCabeceraPng(buf: Buffer): boolean {
  return (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}

interface ResultadoConsumoStream {
  buffer: Buffer;
  cabecera: Buffer;
  totalBytes: number;
  excedioLimite: boolean;
  sha256Hex: string;
}

/**
 * Consume completamente el stream de un archivo multipart calculando SHA-256 en vuelo
 * y acotando la memoria al límite permitido sin abortar abruptamente el socket TCP.
 */
async function consumirStreamConHashYLite(
  stream: AsyncIterable<Buffer | Uint8Array> & { truncated?: boolean },
  maxBytes: number,
): Promise<ResultadoConsumoStream> {
  const hash = createHash('sha256');
  const chunks: Buffer[] = [];
  const cabeceraChunks: Buffer[] = [];
  let cabeceraLen = 0;
  let totalBytes = 0;
  let excedioLimite = false;

  for await (const rawChunk of stream) {
    const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
    totalBytes += chunk.length;

    if (cabeceraLen < 16) {
      const faltante = 16 - cabeceraLen;
      const porcion = chunk.subarray(0, faltante);
      cabeceraChunks.push(porcion);
      cabeceraLen += porcion.length;
    }

    if (!excedioLimite && totalBytes <= maxBytes && !stream.truncated) {
      chunks.push(chunk);
      hash.update(chunk);
    } else {
      excedioLimite = true;
    }
  }

  if (stream.truncated) {
    excedioLimite = true;
  }

  return {
    buffer: excedioLimite ? Buffer.alloc(0) : Buffer.concat(chunks),
    cabecera: Buffer.concat(cabeceraChunks),
    totalBytes,
    excedioLimite,
    sha256Hex: excedioLimite ? '' : hash.digest('hex'),
  };
}

async function drenarStreamDescartado(stream: AsyncIterable<unknown>): Promise<void> {
  for await (const chunk of stream) {
    void chunk;
  }
}

function extraerCampoTexto(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function asegurarMultipart(req: FastifyRequest): void {
  if (typeof req.isMultipart !== 'function' || !req.isMultipart()) {
    throw new AppException(
      ERRORES.UNSUPPORTED_MEDIA_TYPE,
      415,
      'Se requiere transporte multipart/form-data para la carga de archivos diagnósticos.',
    );
  }
}

export async function parsearMultipartLaboratorio(
  req: FastifyRequest,
): Promise<{ campos: Record<string, string>; archivoPdf: ArchivoClinicoProcesado }> {
  asegurarMultipart(req);

  const campos: Record<string, string> = {};
  let archivoLeido: {
    consumo: ResultadoConsumoStream;
    fileName: string;
    declaredMime: string;
  } | null = null;
  let errorDiferido: AppException | null = null;

  for await (const part of req.parts()) {
    if (part.type === 'field') {
      campos[part.fieldname] = extraerCampoTexto(part.value);
      continue;
    }

    if (part.fieldname !== 'file' || archivoLeido !== null) {
      await drenarStreamDescartado(part.file);
      errorDiferido ??= new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        'Solo se admite un archivo bajo el campo multipart "file".',
      );
      continue;
    }

    const fileName =
      typeof part.filename === 'string' && part.filename.trim().length > 0
        ? part.filename.trim()
        : 'resultado-laboratorio.pdf';
    const declaredMime = typeof part.mimetype === 'string' ? part.mimetype.trim().toLowerCase() : '';
    const consumo = await consumirStreamConHashYLite(part.file, MAX_PDF_SIZE_BYTES);

    archivoLeido = { consumo, fileName, declaredMime };
  }

  if (errorDiferido) throw errorDiferido;

  if (!archivoLeido || archivoLeido.consumo.totalBytes === 0) {
    throw new AppException(
      ERRORES.VALIDATION_ERROR,
      422,
      'El archivo PDF del resultado de laboratorio es obligatorio (campo multipart "file").',
    );
  }

  if (archivoLeido.consumo.excedioLimite) {
    throw new AppException(
      ERRORES.PAYLOAD_TOO_LARGE,
      413,
      'El archivo PDF excede el tamaño máximo permitido de 10 MB.',
    );
  }

  if (
    archivoLeido.declaredMime &&
    archivoLeido.declaredMime !== 'application/pdf' &&
    archivoLeido.declaredMime !== 'application/octet-stream'
  ) {
    throw new AppException(
      ERRORES.UNSUPPORTED_MEDIA_TYPE,
      415,
      `Tipo MIME no soportado (${archivoLeido.declaredMime}). Se requiere application/pdf.`,
    );
  }

  if (!esCabeceraPdf(archivoLeido.consumo.cabecera)) {
    throw new AppException(
      ERRORES.UNSUPPORTED_MEDIA_TYPE,
      415,
      'El contenido del archivo no corresponde a un documento PDF válido (debe iniciar con cabecera %PDF).',
    );
  }

  return {
    campos,
    archivoPdf: {
      buffer: archivoLeido.consumo.buffer,
      fileName: archivoLeido.fileName,
      mimeType: 'application/pdf',
      sha256Hex: archivoLeido.consumo.sha256Hex,
    },
  };
}

export async function parsearMultipartImagenes(
  req: FastifyRequest,
): Promise<{
  campos: Record<string, string>;
  informePdf: ArchivoClinicoProcesado;
  imagenes: ArchivoClinicoProcesado[];
  recibioPartesImagen: boolean;
}> {
  asegurarMultipart(req);

  const campos: Record<string, string> = {};
  let informeLeido: {
    consumo: ResultadoConsumoStream;
    fileName: string;
    declaredMime: string;
  } | null = null;
  const imagenesLeidas: Array<{
    consumo: ResultadoConsumoStream;
    fileName: string;
    declaredMime: string;
    indice: number;
  }> = [];
  let conteoImagenesRecibidas = 0;
  let errorDiferido: AppException | null = null;

  for await (const part of req.parts()) {
    if (part.type === 'field') {
      campos[part.fieldname] = extraerCampoTexto(part.value);
      continue;
    }

    if (part.fieldname === 'report') {
      if (informeLeido !== null) {
        await drenarStreamDescartado(part.file);
        errorDiferido ??= new AppException(
          ERRORES.VALIDATION_ERROR,
          422,
          'Solo se admite un informe PDF bajo el campo multipart "report".',
        );
        continue;
      }

      const fileName =
        typeof part.filename === 'string' && part.filename.trim().length > 0
          ? part.filename.trim()
          : 'informe-radiologico.pdf';
      const declaredMime =
        typeof part.mimetype === 'string' ? part.mimetype.trim().toLowerCase() : '';
      const consumo = await consumirStreamConHashYLite(part.file, MAX_PDF_SIZE_BYTES);
      informeLeido = { consumo, fileName, declaredMime };
      continue;
    }

    if (part.fieldname === 'images') {
      conteoImagenesRecibidas += 1;
      if (conteoImagenesRecibidas > MAX_IMAGES_COUNT) {
        await drenarStreamDescartado(part.file);
        errorDiferido ??= new AppException(
          ERRORES.VALIDATION_ERROR,
          422,
          `El estudio radiológico no puede contener más de ${MAX_IMAGES_COUNT} imágenes clave adjuntas.`,
        );
        continue;
      }

      const fileName =
        typeof part.filename === 'string' && part.filename.trim().length > 0
          ? part.filename.trim()
          : `placa-${conteoImagenesRecibidas}.jpg`;
      const declaredMime =
        typeof part.mimetype === 'string' ? part.mimetype.trim().toLowerCase() : '';
      const consumo = await consumirStreamConHashYLite(part.file, MAX_IMAGE_SIZE_BYTES);
      imagenesLeidas.push({
        consumo,
        fileName,
        declaredMime,
        indice: conteoImagenesRecibidas,
      });
      continue;
    }

    await drenarStreamDescartado(part.file);
    errorDiferido ??= new AppException(
      ERRORES.VALIDATION_ERROR,
      422,
      `Campo de archivo multipart desconocido: "${part.fieldname}".`,
    );
  }

  if (!informeLeido || informeLeido.consumo.totalBytes === 0) {
    throw new AppException(
      ERRORES.VALIDATION_ERROR,
      422,
      'El informe radiológico en formato PDF es obligatorio (campo multipart "report").',
    );
  }

  if (informeLeido.consumo.excedioLimite) {
    throw new AppException(
      ERRORES.PAYLOAD_TOO_LARGE,
      413,
      'El informe radiológico excede el tamaño máximo permitido de 10 MB.',
    );
  }

  if (
    informeLeido.declaredMime &&
    informeLeido.declaredMime !== 'application/pdf' &&
    informeLeido.declaredMime !== 'application/octet-stream'
  ) {
    throw new AppException(
      ERRORES.UNSUPPORTED_MEDIA_TYPE,
      415,
      `Tipo MIME no soportado para informe (${informeLeido.declaredMime}). Se requiere application/pdf.`,
    );
  }

  if (!esCabeceraPdf(informeLeido.consumo.cabecera)) {
    throw new AppException(
      ERRORES.UNSUPPORTED_MEDIA_TYPE,
      415,
      'El informe radiológico no es un documento PDF válido (debe iniciar con cabecera %PDF).',
    );
  }

  if (errorDiferido) throw errorDiferido;

  const imagenes: ArchivoClinicoProcesado[] = [];
  for (const img of imagenesLeidas) {
    if (img.consumo.totalBytes === 0) {
      throw new AppException(
        ERRORES.VALIDATION_ERROR,
        422,
        `La imagen #${img.indice} (${img.fileName}) está vacía.`,
      );
    }

    if (img.consumo.excedioLimite) {
      throw new AppException(
        ERRORES.PAYLOAD_TOO_LARGE,
        413,
        `La imagen #${img.indice} (${img.fileName}) supera el límite máximo permitido de 5 MB.`,
      );
    }

    const esJpeg = esCabeceraJpeg(img.consumo.cabecera);
    const esPng = esCabeceraPng(img.consumo.cabecera);

    if (!esJpeg && !esPng) {
      throw new AppException(
        ERRORES.UNSUPPORTED_MEDIA_TYPE,
        415,
        `La imagen #${img.indice} (${img.fileName}) no contiene una firma binaria válida de JPEG o PNG.`,
      );
    }

    const mimeReal = esPng ? 'image/png' : 'image/jpeg';
    if (
      img.declaredMime &&
      img.declaredMime !== 'application/octet-stream' &&
      img.declaredMime !== mimeReal
    ) {
      throw new AppException(
        ERRORES.UNSUPPORTED_MEDIA_TYPE,
        415,
        `El tipo MIME declarado (${img.declaredMime}) no coincide con el formato real (${mimeReal}) de la imagen #${img.indice}.`,
      );
    }

    imagenes.push({
      buffer: img.consumo.buffer,
      fileName: img.fileName,
      mimeType: mimeReal,
      sha256Hex: img.consumo.sha256Hex,
    });
  }

  return {
    campos,
    informePdf: {
      buffer: informeLeido.consumo.buffer,
      fileName: informeLeido.fileName,
      mimeType: 'application/pdf',
      sha256Hex: informeLeido.consumo.sha256Hex,
    },
    imagenes,
    recibioPartesImagen: conteoImagenesRecibidas > 0,
  };
}
