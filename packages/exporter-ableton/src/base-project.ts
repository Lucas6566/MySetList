import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { createDiagnostic, fail, succeed, type Diagnostic, type Result, type TrackRole } from '@mysetlist/core';
import {
  childElement,
  childElements,
  descend,
  descendants,
  parseXml,
  valueOf,
  type Document,
  type Element,
} from './xml.js';

/** Única versão do Live cujo esquema de `.als` este exportador conhece. */
export const SUPPORTED_LIVE_MAJOR = 12;

export interface LiveVersion {
  /** Versão do Live que gravou o arquivo, como escrita no cabeçalho (ex.: "Ableton Live 12.1d1"). */
  readonly creator: string;
  /** Número principal do Live (ex.: 12), quando dá para ler. */
  readonly major: number | undefined;
}

export interface BaseProject {
  readonly path: string;
  readonly document: Document;
  readonly liveSet: Element;
  readonly version: LiveVersion;
  /** Tempo fixo do projeto, em BPM. */
  readonly tempoBpm: number;
}

export interface TrackNames {
  readonly vs: string;
  readonly click: string;
}

export const DEFAULT_TRACK_NAMES: TrackNames = { vs: 'VS', click: 'Click' };

export type AudioTracks = Readonly<Record<TrackRole, Element>>;

function error(code: string, message: string, path?: string, field?: TrackRole): Diagnostic {
  return createDiagnostic('error', code, message, {
    ...(path === undefined ? {} : { path }),
    ...(field === undefined ? {} : { field }),
  });
}

/** Lê e valida o projeto-base: arquivo legível, gzip com XML do Ableton, Live 12 e tempo fixo. */
export async function readBaseProject(path: string): Promise<Result<BaseProject>> {
  let bytes: Buffer;
  try {
    bytes = await readFile(path);
  } catch (cause) {
    const code = (cause as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return fail([error('BASE_NOT_FOUND', `O projeto-base não foi encontrado: ${path}`, path)]);
    }
    if (code === 'EISDIR') {
      return fail([error('BASE_NOT_A_FILE', `O projeto-base aponta para uma pasta, não para um arquivo .als: ${path}`, path)]);
    }
    return fail([error('BASE_NOT_READABLE', `Não foi possível ler o projeto-base (${code ?? 'erro desconhecido'}): ${path}`, path)]);
  }
  return parseBaseProject(bytes, path);
}

/** Valida os bytes de um `.als` já lido (separado da leitura do disco para ser testável). */
export function parseBaseProject(bytes: Buffer, path: string): Result<BaseProject> {
  const notAls = (reason: string) =>
    fail<BaseProject>([error('BASE_NOT_ALS', `O arquivo não é um projeto Ableton válido (${reason}): ${path}`, path)]);

  let text: string;
  try {
    text = gunzipSync(bytes).toString('utf8').replace(/^﻿/, '');
  } catch {
    return notAls('não é um arquivo .als comprimido com gzip');
  }

  let document: Document;
  try {
    document = parseXml(text);
  } catch {
    return notAls('o conteúdo não é um XML bem formado');
  }

  const root = document.documentElement;
  if (root === null || root.tagName !== 'Ableton') return notAls('a raiz do XML não é "Ableton"');
  const liveSet = childElement(root, 'LiveSet');
  if (liveSet === undefined) return notAls('não há "LiveSet" no XML');

  const version = readVersion(root);
  if (version.major !== SUPPORTED_LIVE_MAJOR) {
    return fail([
      error(
        'BASE_UNSUPPORTED_VERSION',
        `O projeto-base foi salvo no ${version.creator} e só projetos do Live ${SUPPORTED_LIVE_MAJOR} são aceitos. ` +
          `Abra o projeto no Live ${SUPPORTED_LIVE_MAJOR} e salve-o de novo: ${path}`,
        path,
      ),
    ]);
  }

  const tempo = readFixedTempo(liveSet, path);
  if (!tempo.ok) return fail(tempo.diagnostics);

  return succeed({ path, document, liveSet, version, tempoBpm: tempo.value });
}

function readVersion(root: Element): LiveVersion {
  const creator = root.getAttribute('Creator')?.trim() || `Live (esquema ${root.getAttribute('MajorVersion') ?? 'desconhecido'})`;
  const fromMinor = /^(\d+)/.exec(root.getAttribute('MinorVersion') ?? '');
  const fromCreator = /Live\s+(\d+)/i.exec(creator);
  const digits = fromMinor?.[1] ?? fromCreator?.[1];
  return { creator, major: digits === undefined ? undefined : Number(digits) };
}

/** Lê `MainTrack/DeviceChain/Mixer/Tempo/Manual` e recusa tempo automatizado ou ilegível. */
function readFixedTempo(liveSet: Element, path: string): Result<number> {
  const mainTrack = childElement(liveSet, 'MainTrack');
  const tempoElement = mainTrack === undefined ? undefined : descend(mainTrack, 'DeviceChain', 'Mixer', 'Tempo');
  const tempo = Number(tempoElement === undefined ? undefined : valueOf(tempoElement, 'Manual'));
  if (mainTrack === undefined || tempoElement === undefined || !Number.isFinite(tempo) || tempo <= 0) {
    return fail([error('BASE_TEMPO_UNREADABLE', `Não foi possível ler o tempo do projeto-base: ${path}`, path)]);
  }

  // Sem o identificador do alvo não há como saber se o tempo é automatizado: recusar é mais seguro que supor.
  const targetId = descend(tempoElement, 'AutomationTarget')?.getAttribute('Id');
  if (targetId == null || targetId === '') {
    return fail([error('BASE_TEMPO_UNREADABLE', `Não foi possível confirmar que o tempo do projeto-base é fixo: ${path}`, path)]);
  }
  const envelopes = descendants(mainTrack, 'AutomationEnvelope').filter(
    (envelope) => descend(envelope, 'EnvelopeTarget', 'PointeeId')?.getAttribute('Value') === targetId,
  );
  const automated = envelopes.some((envelope) => {
    const eventsElement = descend(envelope, 'Automation', 'Events');
    const events = eventsElement === undefined ? [] : childElements(eventsElement, 'FloatEvent');
    // O Live mantém um único evento inicial com o valor fixo; mais que isso, ou um valor diferente, é automação.
    return events.length > 1 || events.some((event) => Number(event.getAttribute('Value')) !== tempo);
  });
  if (automated) {
    return fail([
      error(
        'BASE_TEMPO_AUTOMATED',
        `O projeto-base tem automação de tempo e só tempo fixo é suportado. Remova a automação do tempo e salve de novo: ${path}`,
        path,
      ),
    ]);
  }
  return succeed(tempo);
}

function trackLabel(track: Element): string {
  const name = childElement(track, 'Name');
  if (name === undefined) return '';
  const user = valueOf(name, 'UserName')?.trim();
  return user !== undefined && user !== '' ? user : (valueOf(name, 'EffectiveName')?.trim() ?? '');
}

/** O `Events` dos clips do Arrangement (a `MainSequencer`, nunca a cópia da `FreezeSequencer`). */
export function arrangementEvents(track: Element): Element | undefined {
  return descend(track, 'DeviceChain', 'MainSequencer', 'Sample', 'ArrangerAutomation', 'Events');
}

/**
 * Localiza as tracks de áudio de VS e de Click pelo nome. Falta, duplicidade e track que já
 * tem clips viram erros — nunca se escolhe outra track em silêncio.
 */
export function findAudioTracks(project: BaseProject, names: TrackNames): Result<AudioTracks> {
  const tracksElement = childElement(project.liveSet, 'Tracks');
  const audioTracks = tracksElement === undefined ? [] : childElements(tracksElement, 'AudioTrack');
  const available = audioTracks.map(trackLabel);
  const listed = available.length === 0 ? 'nenhuma' : available.map((name) => `"${name}"`).join(', ');

  const problems: Diagnostic[] = [];
  const found: Partial<Record<TrackRole, Element>> = {};

  for (const role of ['vs', 'click'] as const) {
    const wanted = names[role];
    const matches = audioTracks.filter((track) => trackLabel(track).toLowerCase() === wanted.trim().toLowerCase());
    if (matches.length === 0) {
      problems.push(
        error(
          'TRACK_NOT_FOUND',
          `O projeto-base não tem uma track de áudio chamada "${wanted}". Tracks de áudio disponíveis: ${listed}.`,
          project.path,
          role,
        ),
      );
      continue;
    }
    if (matches.length > 1) {
      problems.push(
        error('TRACK_AMBIGUOUS', `Há ${matches.length} tracks de áudio chamadas "${wanted}"; deixe só uma.`, project.path, role),
      );
      continue;
    }
    const track = matches[0] as Element;
    const events = arrangementEvents(track);
    if (events === undefined) {
      problems.push(error('TRACK_INVALID', `A track "${wanted}" não tem a estrutura de clips do Arrangement esperada.`, project.path, role));
    } else if (childElements(events).length > 0) {
      problems.push(error('TRACK_NOT_EMPTY', `A track "${wanted}" já tem clips no Arrangement; ela precisa estar vazia.`, project.path, role));
    } else {
      found[role] = track;
    }
  }

  if (problems.length > 0 || found.vs === undefined || found.click === undefined) return fail(problems);
  return succeed({ vs: found.vs, click: found.click });
}
