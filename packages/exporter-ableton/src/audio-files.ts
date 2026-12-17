import { constants } from 'node:fs';
import { copyFile, stat } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { createDiagnostic, fail, succeed, type Diagnostic, type ProjectPlan, type Result, type TrackRole } from '@mysetlist/core';

/** Pasta, dentro do projeto, onde ficam os áudios copiados. */
export const SAMPLES_FOLDER = ['Samples', 'Imported'] as const;

const INVALID_CHARACTERS = /[<>:"/\\|?*\u0000-\u001f]/g;
const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const MAX_NAME_LENGTH = 80;

/** Deixa um texto qualquer (nome de música ou de projeto) válido como nome de arquivo no Windows. */
export function sanitizeFileName(name: string, fallback = 'Sem nome'): string {
  let safe = name
    .replace(INVALID_CHARACTERS, '_')
    .replace(/\s+/g, ' ')
    .trim();
  if (safe.length > MAX_NAME_LENGTH) safe = safe.slice(0, MAX_NAME_LENGTH);
  safe = safe.replace(/[. ]+$/, '');
  if (safe === '') return fallback;
  if (RESERVED_NAMES.test(safe.split('.')[0] ?? '')) safe = `_${safe}`;
  return safe;
}

/** Identifica um arquivo de origem; no Windows, `C:\\Click\\a.mp3` e `c:/click/A.MP3` são o mesmo arquivo. */
export function sourceKey(path: string): string {
  const full = resolve(path);
  return process.platform === 'win32' ? full.toLowerCase() : full;
}

/** Chave de uma cópia: o mesmo arquivo usado como VS e como click gera duas cópias, cada uma com o seu rótulo. */
export function copyKey(role: TrackRole, sourcePath: string): string {
  return `${role}|${sourceKey(sourcePath)}`;
}

export interface AudioCopy {
  readonly role: TrackRole;
  /** Arquivo de origem, como veio no plano. */
  readonly sourcePath: string;
  /** Nome do arquivo dentro de `Samples/Imported`. */
  readonly fileName: string;
}

/**
 * Decide o nome de cada áudio no projeto: `NN - <música> - VS|Click.<ext>`, em que `NN` é a
 * posição da música. Um arquivo de origem usado várias vezes com o mesmo papel (por exemplo, o
 * mesmo click em várias músicas) ganha um só nome e uma só cópia. Nomes nunca colidem, nem ignorando maiúsculas, que é como o Windows compara.
 */
export function planAudioCopies(plan: ProjectPlan): Map<string, AudioCopy> {
  const positions = new Map(plan.markers.map((marker, index) => [marker.songId, { number: index + 1, name: marker.name }]));
  const width = Math.max(2, String(plan.markers.length).length);
  const copies = new Map<string, AudioCopy>();
  const taken = new Set<string>();

  for (const track of plan.tracks) {
    for (const clip of track.clips) {
      const key = copyKey(track.role, clip.sourcePath);
      if (copies.has(key)) continue;
      const position = positions.get(clip.songId);
      const label = track.role === 'vs' ? 'VS' : 'Click';
      const base = `${String(position?.number ?? 0).padStart(width, '0')} - ${sanitizeFileName(position?.name ?? clip.songId, 'Música')} - ${label}`;
      const extension = extname(clip.sourcePath);

      let fileName = `${base}${extension}`;
      for (let attempt = 2; taken.has(fileName.toLowerCase()); attempt++) fileName = `${base} (${attempt})${extension}`;
      taken.add(fileName.toLowerCase());
      copies.set(key, { role: track.role, sourcePath: clip.sourcePath, fileName });
    }
  }
  return copies;
}

export interface CopiedAudio extends AudioCopy {
  readonly copiedPath: string;
  readonly sizeBytes: number;
  readonly modifiedSeconds: number;
}

/** Copia cada arquivo bit a bit para a pasta de destino, sem nunca sobrescrever. */
export async function copyAudioFiles(
  copies: Iterable<AudioCopy>,
  destinationDir: string,
  onCopy?: (copy: AudioCopy, index: number, total: number) => void,
): Promise<Result<Map<string, CopiedAudio>>> {
  const copied = new Map<string, CopiedAudio>();
  const problems: Diagnostic[] = [];
  const list = [...copies];

  for (const [position, copy] of list.entries()) {
    onCopy?.(copy, position + 1, list.length);
    const key = copyKey(copy.role, copy.sourcePath);
    const copiedPath = join(destinationDir, copy.fileName);
    try {
      await copyFile(copy.sourcePath, copiedPath, constants.COPYFILE_EXCL);
      const info = await stat(copiedPath);
      copied.set(key, { ...copy, copiedPath, sizeBytes: info.size, modifiedSeconds: Math.floor(info.mtimeMs / 1000) });
    } catch (cause) {
      const code = (cause as NodeJS.ErrnoException).code ?? 'erro desconhecido';
      problems.push(
        createDiagnostic('error', 'AUDIO_COPY_FAILED', `Não foi possível copiar o áudio (${code}): ${copy.sourcePath}`, {
          path: copy.sourcePath,
        }),
      );
    }
  }
  return problems.length > 0 ? fail(problems) : succeed(copied);
}
