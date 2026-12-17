import { createSong, type AudioRef, type Song } from '../src/index.js';

export function audio(path: string, durationSeconds: number): AudioRef {
  return { path, durationSeconds };
}

type SongSpec =
  | { name?: string; vs: number; click?: never }
  | { name?: string; click: number; vs?: never };

/** Cria uma música válida para os testes (VS ou click); lança se a entrada for inválida. */
export function song(id: string, options: SongSpec): Song {
  const result = createSong({
    id,
    name: options.name ?? `Música ${id}`,
    vs: options.vs === undefined ? undefined : audio(`C:/vs/${id}.wav`, options.vs),
    click: options.click === undefined ? undefined : audio(`C:/click/${id}.wav`, options.click),
  });
  if (!result.ok) {
    throw new Error(`Música de teste inválida: ${result.diagnostics.map((d) => d.code).join(', ')}`);
  }
  return result.value;
}
