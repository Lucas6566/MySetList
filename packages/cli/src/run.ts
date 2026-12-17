import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createDiagnostic, fail, succeed, type Diagnostic, type ProjectExporter, type Result } from '@mysetlist/core';
import { generateProject, type GenerateProgress } from '@mysetlist/engine';
import {
  createAbletonExporter,
  type AbletonExportOptions,
  type AbletonExportOutput,
} from '@mysetlist/exporter-ableton';
import { createMusicMetadataProbe, type AudioProbe, type SongRequest } from '@mysetlist/inputs';
import { formatDiagnostics, formatSummary } from './format.js';
import { USAGE } from './help.js';
import { parseManifest, type Manifest } from './manifest.js';
import { parseArguments, type Overrides } from './options.js';

/** 0: gerou. 1: há algo que o usuário pode corrigir. 2: falha inesperada. */
export const EXIT_OK = 0;
export const EXIT_USER_ERROR = 1;
export const EXIT_UNEXPECTED = 2;

export interface CliIo {
  stdout(text: string): void;
  stderr(text: string): void;
  /** Pasta a partir da qual valem os caminhos digitados nas opções do comando. */
  readonly cwd: string;
}

export interface CliDependencies {
  readonly probe: AudioProbe;
  readonly exporter: ProjectExporter<AbletonExportOptions, AbletonExportOutput>;
}

export function createDefaultDependencies(): CliDependencies {
  const probe = createMusicMetadataProbe();
  return { probe, exporter: createAbletonExporter({ probe }) };
}

/** Executa o comando e devolve o código de saída; nunca lança (falhas inesperadas viram código 2). */
export async function run(
  argv: readonly string[],
  io: CliIo,
  dependencies: CliDependencies = createDefaultDependencies(),
): Promise<number> {
  try {
    return await execute(argv, io, dependencies);
  } catch (cause) {
    const detail = cause instanceof Error ? (cause.stack ?? cause.message) : String(cause);
    io.stderr(`Erro inesperado: ${detail}\n`);
    return EXIT_UNEXPECTED;
  }
}

async function execute(argv: readonly string[], io: CliIo, { probe, exporter }: CliDependencies): Promise<number> {
  const args = parseArguments(argv);
  if (!args.ok) {
    io.stderr(`${args.diagnostics.map((d) => d.message).join('\n')}\n\n${USAGE}`);
    return EXIT_USER_ERROR;
  }
  if (args.value.command === 'help') {
    io.stdout(USAGE);
    return EXIT_OK;
  }

  const { manifestPath, overrides } = args.value;
  const manifest = await loadManifest(resolve(io.cwd, manifestPath));
  if (!manifest.ok) return reportFailure(io, manifest.diagnostics);

  const settings = mergeSettings(manifest.value, overrides, io.cwd);
  if (!settings.ok) return reportFailure(io, [...manifest.diagnostics, ...settings.diagnostics]);

  const songs: SongRequest[] = manifest.value.songs.map((song, index) => ({
    id: `musica-${index + 1}`,
    name: song.name,
    vs: song.vs,
    click: song.click,
  }));

  const result = await generateProject(
    { songs, exportOptions: settings.value },
    { probe, exporter, onProgress: (event) => io.stdout(progressLine(event)) },
  );
  const diagnostics = [...manifest.diagnostics, ...result.diagnostics];
  if (!result.ok) return reportFailure(io, diagnostics);

  if (diagnostics.length > 0) io.stderr(`${formatDiagnostics(diagnostics)}\n`);
  io.stdout(`\n${formatSummary(result.value.plan, result.value.output.alsPath)}`);
  return EXIT_OK;
}

function reportFailure(io: CliIo, diagnostics: readonly Diagnostic[]): number {
  io.stderr(`${formatDiagnostics(diagnostics)}\n`);
  return EXIT_USER_ERROR;
}

function progressLine(event: GenerateProgress): string {
  switch (event.kind) {
    case 'resolving':
      return `Conferindo ${event.songCount} música(s) e o projeto-base...\n`;
    case 'exporting':
      return 'Gerando o projeto...\n';
    case 'copying':
      return `  Copiando (${event.index}/${event.total}) ${event.file}\n`;
  }
}

async function loadManifest(path: string): Promise<Result<Manifest>> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (cause) {
    const code = (cause as NodeJS.ErrnoException).code;
    const message =
      code === 'ENOENT' || code === 'ENOTDIR'
        ? `O manifesto não foi encontrado: ${path}`
        : code === 'EISDIR'
          ? `O manifesto aponta para uma pasta, não para um arquivo .json: ${path}`
          : `Não foi possível ler o manifesto (${code ?? 'erro desconhecido'}): ${path}`;
    return fail([createDiagnostic('error', 'MANIFEST_NOT_READABLE', message, { path })]);
  }
  return parseManifest(text, path);
}

/** Junta manifesto e opções (as opções prevalecem) nas configurações do exportador. */
function mergeSettings(manifest: Manifest, overrides: Overrides, cwd: string): Result<AbletonExportOptions> {
  const fromCwd = (path: string | undefined) => (path === undefined ? undefined : resolve(cwd, path));
  const baseProjectPath = fromCwd(overrides.base) ?? manifest.base;
  const outputDir = fromCwd(overrides.output) ?? manifest.output;

  const problems: Diagnostic[] = [];
  if (baseProjectPath === undefined) {
    problems.push(createDiagnostic('error', 'MANIFEST_FIELD_MISSING', 'Informe o projeto-base: o campo "base" do manifesto ou a opção --base.'));
  }
  if (outputDir === undefined) {
    problems.push(createDiagnostic('error', 'MANIFEST_FIELD_MISSING', 'Informe a pasta de saída: o campo "output" do manifesto ou a opção --output.'));
  }
  if (problems.length > 0 || baseProjectPath === undefined || outputDir === undefined) return fail(problems);

  const vs = overrides.trackVs ?? manifest.tracks.vs;
  const click = overrides.trackClick ?? manifest.tracks.click;
  return succeed({
    baseProjectPath,
    outputDir,
    projectName: overrides.name ?? manifest.name,
    ...(vs === undefined && click === undefined ? {} : { trackNames: { ...(vs === undefined ? {} : { vs }), ...(click === undefined ? {} : { click }) } }),
  });
}

