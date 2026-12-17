import { createDiagnostic, fail, succeed, type Result } from './diagnostics.js';
import type { Song } from './song.js';

/** Lista ordenada e imutável de músicas. Toda operação devolve uma nova setlist. */
export interface Setlist {
  readonly songs: readonly Song[];
}

export function emptySetlist(): Setlist {
  return { songs: [] };
}

export function setlistOf(songs: readonly Song[]): Setlist {
  return { songs: [...songs] };
}

/** Adiciona a música ao final. Falha se já existir uma música com o mesmo id. */
export function addSong(setlist: Setlist, song: Song): Result<Setlist> {
  if (setlist.songs.some((s) => s.id === song.id)) {
    return fail([
      createDiagnostic(
        'error',
        'DUPLICATE_SONG_ID',
        `Já existe uma música com o identificador "${song.id}" na setlist.`,
        { songId: song.id, songName: song.name },
      ),
    ]);
  }
  return succeed({ songs: [...setlist.songs, song] });
}

/** Remove a música pelo id. Falha, sem alterar a setlist, se ela não existir. */
export function removeSong(setlist: Setlist, songId: string): Result<Setlist> {
  if (!setlist.songs.some((s) => s.id === songId)) {
    return fail([notFound(songId)]);
  }
  return succeed({ songs: setlist.songs.filter((s) => s.id !== songId) });
}

/** Move a música para a posição indicada (0 é a primeira). */
export function moveSong(setlist: Setlist, songId: string, toIndex: number): Result<Setlist> {
  const from = setlist.songs.findIndex((s) => s.id === songId);
  const moving = setlist.songs[from];
  if (from === -1 || moving === undefined) {
    return fail([notFound(songId)]);
  }
  if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= setlist.songs.length) {
    return fail([
      createDiagnostic(
        'error',
        'INVALID_POSITION',
        `A posição ${toIndex} não existe numa setlist com ${setlist.songs.length} música(s).`,
        { songId, songName: moving.name },
      ),
    ]);
  }
  const rest = setlist.songs.filter((s) => s.id !== songId);
  rest.splice(toIndex, 0, moving);
  return succeed({ songs: rest });
}

function notFound(songId: string) {
  return createDiagnostic(
    'error',
    'SONG_NOT_FOUND',
    `A música "${songId}" não está na setlist.`,
    { songId },
  );
}
