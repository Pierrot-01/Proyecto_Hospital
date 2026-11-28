import { Injectable } from '@nestjs/common';
import type { EmbeddingGatewayPort } from '../../application/ports/embedding-gateway.port';

const DIMENSIONES = 1536;

@Injectable()
export class DeterministicEmbeddingAdapter implements EmbeddingGatewayPort {
  async generarEmbedding(texto: string): Promise<number[]> {
    const vector = new Array<number>(DIMENSIONES).fill(0);
    const palabras = texto
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[¿?¡!,.:;()\-_/]/g, ' ')
      .split(/\s+/)
      .filter((p) => p.length > 2);

    if (palabras.length === 0) {
      vector[0] = 1;
      return vector;
    }

    for (const palabra of palabras) {
      let hash = 5381;
      for (let i = 0; i < palabra.length; i++) {
        hash = (hash * 33) ^ palabra.charCodeAt(i);
      }
      const idx = Math.abs(hash) % DIMENSIONES;
      vector[idx] = (vector[idx] ?? 0) + 1;

      // También proyectar n-gramas de caracteres para similitud morfológica
      for (let i = 0; i < palabra.length - 2; i++) {
        const tri = palabra.slice(i, i + 3);
        let subHash = 0;
        for (let j = 0; j < tri.length; j++) {
          subHash = (subHash * 31) + tri.charCodeAt(j);
        }
        const subIdx = Math.abs(subHash) % DIMENSIONES;
        vector[subIdx] = (vector[subIdx] ?? 0) + 0.5;
      }
    }

    // Normalizar a vector unitario Euclidiano (norma L2 = 1) para distancia coseno
    let sumaCuadrados = 0;
    for (let i = 0; i < DIMENSIONES; i++) {
      const val = vector[i] ?? 0;
      sumaCuadrados += val * val;
    }
    const norma = Math.sqrt(sumaCuadrados);
    if (norma > 0) {
      for (let i = 0; i < DIMENSIONES; i++) {
        const val = vector[i] ?? 0;
        vector[i] = Number((val / norma).toFixed(6));
      }
    }

    return Promise.resolve(vector);
  }
}
