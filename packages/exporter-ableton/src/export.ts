import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  DiagnosticCollector,
  createDiagnostic,
  fail,
  succeed,
  type Diagnostic,
  type ExportProgress,
  type ProjectExporter,
  type ProjectPlan,
  type Result,
} from '@mysetlist/core';
import {
  copyAudioFiles,
  copyKey,
  planAudioCopies,
  sanitizeFileName,
  sourceKey,
  SAMPLES_FOLDER,
  type CopiedAudio,
} from './audio-files.js';
import {
  DEFAULT_TRACK_NAMES,
  arrangementEvents,
  findAudioTracks,
  readBaseProject,
  type AudioTracks,
  type BaseProject,
  type TrackNames,
} from './base-project.js';
import { buildAudioClip, highestClipId, secondsToBeats } from './clip.js';
import { serializeXml } from './xml.js';

export interface AbletonExportOptions {
  /** Projeto-base (`.als` salvo no Live 12) com as tracks de VS e de Click vazias. */
  readonly baseProjectPath: string;
  /** Pasta onde a pasta do projeto gerado será criada. */
  readonly outputDir: string;
  /** Nome do projeto; vira `<Nome> Project/<Nome>.als`. */
  readonly projectName: string;
  /** Nomes das tracks no projeto-base. Padrão: "VS" e "Click". */
  readonly trackNames?: Partial<TrackNames>;
}

export interface ExportedAudio {
  readonly sourcePath: string;
  readonly copiedPath: string;
  /** Caminho gravado no `.als`, relativo à pasta do projeto. */
  readonly relativePath: string;
}

export interface AbletonExportOutput {
  readonly projectDir: string;
  readonly alsPath: string;
  readonly audio: readonly ExportedAudio[];
  readonly clipCount: number;
}

/** O que o exportador precisa saber de cada áudio além do que o plano traz. */
export interface AudioFacts {
  readonly durationSeconds: number;
  readonly sampleRate: number;
}

/** Quem lê as características de um áudio (a sonda do pacote `inputs` serve). */
export interface AudioFactsSource {
  probe(path: string): Promise<Result<AudioFacts>>;
}

export interface AbletonExporterDependencies {
  readonly probe: AudioFactsSource;
}

/** Cria o exportador de projetos do Ableton Live 12. */
export function createAbletonExporter(
  dependencies: AbletonExporterDependencies,
): ProjectExporter<AbletonExportOptions, AbletonExportOutput> {
  return {
    check: async (options) => {
      const { diagnostics, ready } = await prepare(options);
      return ready === undefined ? fail(diagnostics.toArray()) : succeed(undefined, diagnostics.toArray());
    },
    export: (plan, options, onProgress) => exportProject(plan, options, dependencies, onProgress),
  };
}

interface Prepared {
  readonly diagnostics: DiagnosticCollector;
  readonly projectName: string;
  readonly projectDir: string;
  /** Presente só quando a conferência não achou nenhum erro. */
  readonly ready?: { readonly base: BaseProject; readonly tracks: AudioTracks; readonly destinationExisted: boolean };
}

/**
 * Tudo o que se confere sem o plano: nome, projeto-base, tracks e pasta de destino. Reúne todos
 * os problemas de uma vez e não escreve nada.
 */
async function prepare(options: AbletonExportOptions): Promise<Prepared> {
  const diagnostics = new DiagnosticCollector();

  const projectName = options.projectName.trim();
  // `??` (e não spread): um `undefined` explícito vindo de quem chama não pode apagar o padrão.
  const trackNames: TrackNames = {
    vs: options.trackNames?.vs ?? DEFAULT_TRACK_NAMES.vs,
    click: options.trackNames?.click ?? DEFAULT_TRACK_NAMES.click,
  };
  if (projectName === '') {
    diagnostics.error('PROJECT_NAME_REQUIRED', 'Informe o nome do projeto a gerar.');
  }
  if (trackNames.vs.trim().toLowerCase() === trackNames.click.trim().toLowerCase()) {
    diagnostics.error('TRACK_NAMES_CONFLICT', `As tracks de VS e de Click precisam ter nomes diferentes (ambos são "${trackNames.vs}").`);
  }

  const base = await readBaseProject(options.baseProjectPath);
  diagnostics.addAll(base.diagnostics);
  const tracks = base.ok ? findAudioTracks(base.value, trackNames) : undefined;
  if (tracks !== undefined) diagnostics.addAll(tracks.diagnostics);

  const projectDir = resolve(options.outputDir, `${sanitizeFileName(projectName, 'Projeto')} Project`);
  const destination = await checkDestination(projectDir);
  diagnostics.addAll(destination.diagnostics);

  if (diagnostics.hasErrors || !base.ok || tracks === undefined || !tracks.ok || !destination.ok) {
    return { diagnostics, projectName, projectDir };
  }
  return {
    diagnostics,
    projectName,
    projectDir,
    ready: { base: base.value, tracks: tracks.value, destinationExisted: destination.value.existed },
  };
}

async function exportProject(
  plan: ProjectPlan,
  options: AbletonExportOptions,
  { probe }: AbletonExporterDependencies,
  onProgress?: (event: ExportProgress) => void,
): Promise<Result<AbletonExportOutput>> {
  // 1. Tudo o que pode falhar é conferido antes de escrever qualquer coisa no disco.
  const { diagnostics, projectName, projectDir, ready } = await prepare(options);

  const copies = planAudioCopies(plan);
  const facts = await probeAll([...copies.values()].map((copy) => copy.sourcePath), probe);
  diagnostics.addAll(facts.diagnostics);

  if (diagnostics.hasErrors || ready === undefined || !facts.ok) {
    return fail(diagnostics.toArray());
  }
  const { base, tracks, destinationExisted } = ready;

  warnAboutIgnoredSettings(plan, diagnostics);

  // 2. Escrita: só em pasta nova (ou vazia); qualquer falha desfaz o que foi criado aqui.
  const created: string[] = destinationExisted ? [] : [projectDir];
  const samplesDir = join(projectDir, ...SAMPLES_FOLDER);
  try {
    await mkdir(samplesDir, { recursive: true });
    if (destinationExisted) created.push(join(projectDir, SAMPLES_FOLDER[0]));

    const copied = await copyAudioFiles(copies.values(), samplesDir, (copy, index, total) =>
      onProgress?.({ kind: 'copying', file: copy.fileName, index, total }),
    );
    if (!copied.ok) {
      await undo(created);
      return fail([...diagnostics.toArray(), ...copied.diagnostics]);
    }

    const clipCount = injectClips(base, tracks, plan, copied.value, facts.value, projectDir);
    const alsPath = join(projectDir, `${sanitizeFileName(projectName, 'Projeto')}.als`);
    try {
      await writeFile(alsPath, gzipSync(Buffer.from(toXmlText(base), 'utf8')), { flag: 'wx' });
    } catch (cause) {
      // Uma escrita que falha no meio deixa arquivo truncado; só não se apaga o que já existia (EEXIST).
      if ((cause as NodeJS.ErrnoException).code !== 'EEXIST') created.push(alsPath);
      throw cause;
    }
    created.push(alsPath);

    return succeed(
      {
        projectDir,
        alsPath,
        audio: [...copied.value.values()].map((audio) => ({
          sourcePath: audio.sourcePath,
          copiedPath: audio.copiedPath,
          relativePath: relativeSamplePath(audio.fileName),
        })),
        clipCount,
      },
      diagnostics.toArray(),
    );
  } catch (cause) {
    await undo(created);
    const code = (cause as NodeJS.ErrnoException).code ?? (cause instanceof Error ? cause.message : 'erro desconhecido');
    return fail([
      ...diagnostics.toArray(),
      createDiagnostic('error', 'OUTPUT_WRITE_FAILED', `Não foi possível gerar o projeto (${code}): ${projectDir}`, { path: projectDir }),
    ]);
  }
}

/** Ganho e saída do plano ainda não são escritos no `.als`; avisa em vez de ignorar em silêncio. */
function warnAboutIgnoredSettings(plan: ProjectPlan, diagnostics: DiagnosticCollector): void {
  const names = new Map(plan.markers.map((marker) => [marker.songId, marker.name]));
  for (const track of plan.tracks) {
    const label = track.role === 'vs' ? 'VS' : 'Click';
    if (track.output !== undefined) {
      diagnostics.warning(
        'OUTPUT_ROUTE_IGNORED',
        `A saída da track de ${label} foi ignorada: o roteamento do projeto-base é mantido.`,
        { field: track.role },
      );
    }
    for (const clip of track.clips) {
      if (clip.gainDb === undefined) continue;
      const name = names.get(clip.songId) ?? clip.songId;
      diagnostics.warning(
        'GAIN_IGNORED',
        `O ganho de ${clip.gainDb} dB da música "${name}" (${label}) foi ignorado: o clip fica com o ganho padrão.`,
        { songId: clip.songId, songName: name, field: track.role },
      );
    }
  }
}

function relativeSamplePath(fileName: string): string {
  return [...SAMPLES_FOLDER, fileName].join('/');
}

function toXmlText(base: BaseProject): string {
  const text = serializeXml(base.document);
  return text.startsWith('<?xml') ? text : `<?xml version="1.0" encoding="UTF-8"?>\n${text}`;
}

/** Cria os clips do plano e os insere no `Events` da track de VS e da track de Click. */
function injectClips(
  base: BaseProject,
  tracks: AudioTracks,
  plan: ProjectPlan,
  copied: Map<string, CopiedAudio>,
  facts: Map<string, AudioFacts>,
  projectDir: string,
): number {
  const names = new Map(plan.markers.map((marker) => [marker.songId, marker.name]));
  let nextId = highestClipId(base.document) + 1;
  let count = 0;

  for (const track of plan.tracks) {
    const events = arrangementEvents(tracks[track.role]);
    if (events === undefined) throw new Error(`A track de ${track.role} perdeu a estrutura de clips.`);
    for (const clip of track.clips) {
      const audio = copied.get(copyKey(track.role, clip.sourcePath));
      const info = facts.get(sourceKey(clip.sourcePath));
      if (audio === undefined || info === undefined) throw new Error(`Áudio sem cópia ou sem leitura: ${clip.sourcePath}`);
      events.appendChild(
        buildAudioClip(base.document, {
          id: nextId++,
          name: names.get(clip.songId) ?? clip.songId,
          startBeats: secondsToBeats(clip.startSeconds, base.tempoBpm),
          durationSeconds: clip.durationSeconds,
          tempoBpm: base.tempoBpm,
          sample: {
            relativePath: relativeSamplePath(audio.fileName),
            absolutePath: resolve(projectDir, ...SAMPLES_FOLDER, audio.fileName).replaceAll('\\', '/'),
            fileSizeBytes: audio.sizeBytes,
            lastModifiedSeconds: audio.modifiedSeconds,
            durationSamples: Math.round(info.durationSeconds * info.sampleRate),
            sampleRate: info.sampleRate,
          },
        }),
      );
      count++;
    }
  }
  return count;
}

/** A pasta do projeto não pode existir com conteúdo: nunca se sobrescreve um projeto gerado. */
async function checkDestination(projectDir: string): Promise<Result<{ existed: boolean }>> {
  let info;
  try {
    info = await stat(projectDir);
  } catch (cause) {
    const code = (cause as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return succeed({ existed: false });
    return fail([createDiagnostic('error', 'DESTINATION_NOT_READABLE', `Não foi possível acessar a pasta de destino (${code ?? 'erro desconhecido'}): ${projectDir}`, { path: projectDir })]);
  }
  const occupied = !info.isDirectory() || (await readdir(projectDir)).length > 0;
  if (occupied) {
    return fail([
      createDiagnostic(
        'error',
        'DESTINATION_EXISTS',
        `Já existe um projeto (ou outro conteúdo) em ${projectDir}. Nada foi alterado; escolha outra pasta ou outro nome.`,
        { path: projectDir },
      ),
    ]);
  }
  return succeed({ existed: true });
}

/** Lê cada arquivo de origem uma só vez (por `sourceKey`), reunindo todos os problemas. */
async function probeAll(paths: string[], probe: AudioFactsSource): Promise<Result<Map<string, AudioFacts>>> {
  const facts = new Map<string, AudioFacts>();
  const problems: Diagnostic[] = [];
  const seen = new Set<string>();
  for (const path of paths) {
    if (seen.has(sourceKey(path))) continue;
    seen.add(sourceKey(path));
    let result: Result<AudioFacts>;
    try {
      result = await probe.probe(path);
    } catch (cause) {
      problems.push(
        createDiagnostic('error', 'PROBE_FAILED', `Não foi possível analisar o áudio (${cause instanceof Error ? cause.message : String(cause)}): ${path}`, { path }),
      );
      continue;
    }
    if (result.ok) facts.set(sourceKey(path), result.value);
    else problems.push(...result.diagnostics);
  }
  return problems.length > 0 ? fail(problems) : succeed(facts);
}

/** Remove o que esta exportação criou (da mais nova para a mais antiga), sem tocar no resto. */
async function undo(created: readonly string[]): Promise<void> {
  for (const path of [...created].reverse()) {
    await rm(path, { recursive: true, force: true }).catch(() => undefined);
  }
}
