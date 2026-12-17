import type { Result } from './diagnostics.js';
import type { ProjectPlan } from './plan.js';

/** Andamento de uma exportação, para o cliente (linha de comando, interface) mostrar ao usuário. */
export type ExportProgress = {
  readonly kind: 'copying';
  /** Nome do arquivo que está sendo copiado para o projeto. */
  readonly file: string;
  /** Posição (a partir de 1) deste arquivo entre os que serão copiados. */
  readonly index: number;
  readonly total: number;
};

/**
 * Contrato de um exportador de DAW: traduz o plano neutro para o projeto do DAW.
 * Cada DAW (Ableton, Reaper...) implementa o seu, com as próprias opções e o próprio resultado.
 * Falhas esperadas voltam como diagnósticos, nunca como exceção.
 */
export interface ProjectExporter<Options, Output> {
  /**
   * Confere o que não depende do plano (projeto-base, destino, nomes), sem escrever nada.
   * Permite relatar esses problemas junto com os dos arquivos de áudio, antes de haver um plano.
   */
  check(options: Options): Promise<Result<void>>;

  export(plan: ProjectPlan, options: Options, onProgress?: (event: ExportProgress) => void): Promise<Result<Output>>;
}
