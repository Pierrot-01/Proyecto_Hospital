export interface EmbeddingGatewayPort {
  generarEmbedding(texto: string): Promise<number[]>;
}
