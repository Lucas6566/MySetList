import { DiagnosticCollector, fail, succeed, type Result } from './diagnostics.js';
import type { Setlist } from './setlist.js';
import { songAudio, type AudioRef, type Song } from './song.js';

/** Música com o seu lugar na linha do tempo, em segundos. */
export interface PlannedSong {
  readonly song: Song;
  /** Instante em que o áudio da música começa. */
  readonly startSeconds: number;
  /** Tempo que a música ocupa: a duração do seu áudio (VS ou click). */
  readonly durationSeconds: number;
}

export interface SetlistPlan {
  readonly songs: readonly PlannedSong[];
  readonly totalDurationSeconds: number;
}

/**
 * Posiciona as músicas uma logo após a outra, sem intervalo e sem alinhar a compasso.
 * Função pura: mesma entrada, mesmo resultado.
 */
export function planSetlist(setlist: Setlist): Result<SetlistPlan> {
  const diagnostics = new DiagnosticCollector();

  if (setlist.songs.length === 0) {
    diagnostics.error('EMPTY_SETLIST', 'A setlist está vazia: adicione ao menos uma música.');
    return fail(diagnostics.toArray());
  }

  // `setlistOf` aceita qualquer lista; ids repetidos tornariam ambíguos ganhos e marcadores.
  const seenIds = new Set<string>();
  for (const song of setlist.songs) {
    if (seenIds.has(song.id)) {
      diagnostics.error(
        'DUPLICATE_SONG_ID',
        `Há duas músicas com o identificador "${song.id}" na setlist.`,
        { songId: song.id, songName: song.name },
      );
    }
    seenIds.add(song.id);
    checkDuration(diagnostics, song, songAudio(song));
  }
  if (diagnostics.hasErrors) {
    return fail(diagnostics.toArray());
  }

  let cursor = 0;
  const planned: PlannedSong[] = [];
  for (const song of setlist.songs) {
    const durationSeconds = songAudio(song).durationSeconds;
    planned.push({ song, startSeconds: cursor, durationSeconds });
    cursor += durationSeconds;
  }

  return succeed({ songs: planned, totalDurationSeconds: cursor });
}

function checkDuration(diagnostics: DiagnosticCollector, song: Song, audio: AudioRef): void {
  const seconds = audio.durationSeconds;
  if (Number.isFinite(seconds) && seconds > 0) return;

  const label = song.kind === 'vs' ? 'VS' : 'click';
  diagnostics.error(
    'INVALID_DURATION',
    `A duração do ${label} da música "${song.name}" é inválida (${seconds} s): precisa ser um número maior que zero.`,
    { songId: song.id, songName: song.name, field: song.kind, path: audio.path },
  );
}
