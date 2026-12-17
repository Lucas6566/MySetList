import {
  fail,
  planProject,
  succeed,
  type Diagnostic,
  type ExportProgress,
  type ProjectExporter,
  type ProjectPlan,
  type Result,
} from '@mysetlist/core';
import { resolveSetlist, type AudioProbe, type SongRequest } from '@mysetlist/inputs';

/** Etapas da geração, para o cliente mostrar o andamento (a cópia vem do exportador). */
export type GenerateProgress =
  | { readonly kind: 'resolving'; readonly songCount: number }
  | { readonly kind: 'exporting' }
  | ExportProgress;

export interface GenerateRequest<Options> {
  /** A setlist, na ordem em que as músicas devem tocar. */
  readonly songs: readonly SongRequest[];
  /** Opções do exportador (projeto-base, pasta de saída, nomes das tracks...). */
  readonly exportOptions: Options;
}

export interface GenerateDependencies<Options, Output> {
  readonly probe: AudioProbe;
  readonly exporter: ProjectExporter<Options, Output>;
  readonly onProgress?: (event: GenerateProgress) => void;
}

export interface GenerateResult<Output> {
  /** O plano exportado: onde cada música começa, em segundos. */
  readonly plan: ProjectPlan;
  /** O que o exportador devolveu (caminho do projeto, áudios copiados...). */
  readonly output: Output;
}

/**
 * Caso de uso de geração: valida os arquivos das músicas, confere o que o exportador precisa
 * (projeto-base, destino), planeja a sequência e exporta. Os problemas de todas as etapas de
 * conferência voltam juntos; havendo qualquer erro, nada é exportado nem escrito.
 *
 * A sonda e o exportador entram por parâmetro: a linha de comando, a interface e os testes
 * montam as suas e chamam esta mesma função.
 */
export async function generateProject<Options, Output>(
  request: GenerateRequest<Options>,
  { probe, exporter, onProgress }: GenerateDependencies<Options, Output>,
): Promise<Result<GenerateResult<Output>>> {
  onProgress?.({ kind: 'resolving', songCount: request.songs.length });

  // As duas conferências são independentes: ambas rodam, para o usuário ver tudo de uma vez.
  const songs = await resolveSetlist(request.songs, { probe });
  const checked = await exporter.check(request.exportOptions);
  const found: Diagnostic[] = [...songs.diagnostics, ...checked.diagnostics];
  if (!songs.ok || !checked.ok) return fail(found);

  const plan = planProject(songs.value);
  if (!plan.ok) return fail([...found, ...plan.diagnostics]);

  onProgress?.({ kind: 'exporting' });
  // As conferências do exportador são repetidas dentro de `export`; por isso só as das músicas
  // e do plano seguem para o resultado.
  const exported = await exporter.export(plan.value, request.exportOptions, onProgress);
  const diagnostics = [...songs.diagnostics, ...plan.diagnostics, ...exported.diagnostics];
  if (!exported.ok) return fail(diagnostics);

  return succeed({ plan: plan.value, output: exported.value }, diagnostics);
}
