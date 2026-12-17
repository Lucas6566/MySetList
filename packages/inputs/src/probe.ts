import type { Result } from '@mysetlist/core';

/** O que a sonda sabe sobre um arquivo de áudio. */
export interface AudioInfo {
  readonly durationSeconds: number;
  readonly sampleRate: number;
  readonly channels: number;
  /** Contêiner reconhecido pelo conteúdo do arquivo, por exemplo "WAVE" ou "MPEG". */
  readonly container: string;
}

/**
 * Lê as propriedades de um arquivo de áudio sem alterá-lo.
 * Os diagnósticos de erro trazem o caminho; quem chama acrescenta música e campo.
 */
export interface AudioProbe {
  probe(path: string): Promise<Result<AudioInfo>>;
}
