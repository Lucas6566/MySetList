import {
  DiagnosticCollector,
  createDiagnostic,
  createSong,
  fail,
  setlistOf,
  succeed,
  type Diagnostic,
  type Result,
  type Setlist,
  type Song,
  type SongField,
} from '@mysetlist/core';
import { checkReadableFile } from './files.js';
import type { AudioInfo, AudioProbe } from './probe.js';

/** O que o usuário pediu para uma música: o caminho do VS ou o do click, nunca os dois. */
export interface SongRequest {
  readonly id: string;
  readonly name: string;
  readonly vs?: string | undefined;
  readonly click?: string | undefined;
}

export interface ResolveDependencies {
  readonly probe: AudioProbe;
}

/**
 * Confere os arquivos de todas as músicas e entrega a setlist resolvida (caminho absoluto e
 * duração de cada áudio), na ordem pedida. Reúne todos os problemas de uma vez e, havendo
 * qualquer erro, não entrega música alguma.
 */
export async function resolveSetlist(
  requests: readonly SongRequest[],
  { probe }: ResolveDependencies,
): Promise<Result<Setlist>> {
  const diagnostics = new DiagnosticCollector();
  const probed = new Map<string, Promise<Result<AudioInfo>>>();
  const probeOnce = (absolutePath: string) => {
    let pending = probed.get(absolutePath);
    if (pending === undefined) {
      // Uma sonda que lança exceção não pode derrubar a coleta dos demais problemas.
      pending = Promise.resolve()
        .then(() => probe.probe(absolutePath))
        .catch((error: unknown) =>
          fail<AudioInfo>([
            createDiagnostic(
              'error',
              'PROBE_FAILED',
              `Não foi possível analisar o áudio (${error instanceof Error ? error.message : String(error)}): ${absolutePath}`,
              { path: absolutePath },
            ),
          ]),
        );
      probed.set(absolutePath, pending);
    }
    return pending;
  };

  const seenIds = new Set<string>();
  const songs: Song[] = [];

  for (const request of requests) {
    const vs = nonBlank(request.vs);
    const click = nonBlank(request.click);

    // Regras de forma (nome, id, "VS ou click, nunca os dois"), sem tocar no disco.
    const shape = createSong({
      id: request.id,
      name: request.name,
      vs: vs === undefined ? undefined : { path: vs, durationSeconds: 1 },
      click: click === undefined ? undefined : { path: click, durationSeconds: 1 },
    });
    if (!shape.ok) {
      diagnostics.addAll(shape.diagnostics);
      continue;
    }

    // O id já é válido (não vazio); agora sim, ids repetidos (mesma comparação exata do core).
    if (seenIds.has(request.id)) {
      diagnostics.error(
        'DUPLICATE_SONG_ID',
        `Há duas músicas com o identificador "${request.id}".`,
        { songId: request.id, songName: request.name },
      );
      continue;
    }
    seenIds.add(request.id);

    // Depois da checagem de forma, há exatamente um dos dois caminhos.
    const field: Extract<SongField, 'vs' | 'click'> = vs === undefined ? 'click' : 'vs';
    const typedPath = (vs ?? click) as string;
    const report = (problems: readonly Diagnostic[]) => {
      for (const problem of problems) diagnostics.add(describe(problem, request, field, typedPath));
    };

    const readable = await checkReadableFile(typedPath);
    if (!readable.ok) {
      report(readable.diagnostics);
      continue;
    }
    const info = await probeOnce(readable.value);
    if (!info.ok) {
      report(info.diagnostics);
      continue;
    }

    const audio = { path: readable.value, durationSeconds: info.value.durationSeconds };
    const created = createSong({
      id: request.id,
      name: request.name,
      ...(field === 'vs' ? { vs: audio } : { click: audio }),
    });
    if (created.ok) songs.push(created.value);
    else diagnostics.addAll(created.diagnostics);
  }

  if (diagnostics.hasErrors) {
    return fail(diagnostics.toArray());
  }
  return succeed(setlistOf(songs), diagnostics.toArray());
}

/** Caminho sem espaços nas pontas (comuns ao colar); em branco conta como não informado. */
function nonBlank(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === '' ? undefined : trimmed;
}

/** Acrescenta música e campo ao diagnóstico de um arquivo e à sua mensagem. */
function describe(
  problem: Diagnostic,
  request: SongRequest,
  field: 'vs' | 'click',
  typedPath: string,
): Diagnostic {
  const label = field === 'vs' ? 'VS' : 'click';
  return createDiagnostic(
    problem.severity,
    problem.code,
    `Música "${request.name}" (${label}): ${problem.message}`,
    { songId: request.id, songName: request.name, field, path: problem.subject?.path ?? typedPath },
  );
}
