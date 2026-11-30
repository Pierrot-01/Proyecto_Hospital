import type { FastifyRequest } from 'fastify';
import { AppException, ERRORES } from '../../../../shared/http/app.exception';
import type { ImagenVerificacion } from '../../application/use-cases/verificacion-identidad.usecase';

export const MAX_FOTO_VERIFICACION_BYTES = 5 * 1024 * 1024; // 5 MB

const CAMPOS = ['documentFront', 'documentBack', 'selfie'] as const;
type CampoFoto = (typeof CAMPOS)[number];

const ETIQUETA: Record<CampoFoto, string> = {
  documentFront: 'la foto del anverso del DNI',
  documentBack: 'la foto del reverso del DNI',
  selfie: 'la selfie con el DNI',
};

/** Tipo real por la cabecera del archivo (no se confía en el MIME declarado por el navegador). */
function tipoReal(buf: Buffer): ImagenVerificacion['mimeType'] | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (
    buf.length >= 8 &&
    buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }
  return null;
}

/**
 * Lee las tres fotos de la solicitud de verificación (anverso, reverso y selfie).
 * Cada una debe ser JPEG o PNG reales y pesar como máximo 5 MB.
 */
export async function parsearFotosVerificacion(
  req: FastifyRequest,
): Promise<Record<'anverso' | 'reverso' | 'selfie', ImagenVerificacion>> {
  if (typeof req.isMultipart !== 'function' || !req.isMultipart()) {
    throw new AppException(
      ERRORES.UNSUPPORTED_MEDIA_TYPE,
      415,
      'Envíe las fotos como multipart/form-data.',
    );
  }

  const leidas = new Map<CampoFoto, ImagenVerificacion>();

  for await (const part of req.parts()) {
    if (part.type !== 'file') continue;
    const campo = part.fieldname as CampoFoto;
    if (!CAMPOS.includes(campo) || leidas.has(campo)) {
      // Se drena para no dejar el socket a medias.
      for await (const chunk of part.file) void chunk;
      throw new AppException(ERRORES.VALIDATION_ERROR, 422, `Campo de archivo no esperado: «${part.fieldname}».`);
    }

    const chunks: Buffer[] = [];
    let total = 0;
    for await (const raw of part.file as AsyncIterable<Buffer | Uint8Array>) {
      const chunk = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
      total += chunk.length;
      if (total <= MAX_FOTO_VERIFICACION_BYTES) chunks.push(chunk);
    }
    if (total > MAX_FOTO_VERIFICACION_BYTES || part.file.truncated) {
      throw new AppException(
        ERRORES.PAYLOAD_TOO_LARGE,
        413,
        `${ETIQUETA[campo][0]?.toUpperCase()}${ETIQUETA[campo].slice(1)} supera los 5 MB.`,
      );
    }

    const contenido = Buffer.concat(chunks);
    const mimeType = tipoReal(contenido);
    if (!mimeType) {
      throw new AppException(
        ERRORES.UNSUPPORTED_MEDIA_TYPE,
        415,
        `${ETIQUETA[campo][0]?.toUpperCase()}${ETIQUETA[campo].slice(1)} debe ser una imagen JPG o PNG.`,
      );
    }
    leidas.set(campo, { contenido, mimeType });
  }

  for (const campo of CAMPOS) {
    if (!leidas.has(campo)) {
      throw new AppException(ERRORES.VALIDATION_ERROR, 422, `Falta ${ETIQUETA[campo]}.`);
    }
  }

  return {
    anverso: leidas.get('documentFront')!,
    reverso: leidas.get('documentBack')!,
    selfie: leidas.get('selfie')!,
  };
}
