import { DiagnosticCollector, fail, succeed, type Result } from './diagnostics.js';

/** Referência a um arquivo de áudio já medido: caminho e duração em segundos. */
export interface AudioRef {
  readonly path: string;
  readonly durationSeconds: number;
}

interface SongBase {
  readonly id: string;
  readonly name: string;
}

/** Música com VS. O VS já traz o click embutido, então não há click separado. */
export interface VsSong extends SongBase {
  readonly kind: 'vs';
  readonly vs: AudioRef;
}

/** Música sem VS: apenas um click. */
export interface ClickSong extends SongBase {
  readonly kind: 'click';
  readonly click: AudioRef;
}

/** Música já resolvida: um único áudio, VS ou click, nunca os dois. */
export type Song = VsSong | ClickSong;

/** O áudio da música, seja VS ou click. */
export function songAudio(song: Song): AudioRef {
  return song.kind === 'vs' ? song.vs : song.click;
}

export interface SongInput {
  id: string;
  name: string;
  vs?: AudioRef | undefined;
  click?: AudioRef | undefined;
}

/** Cria uma música validando o que é obrigatório: id, nome e exatamente um áudio. */
export function createSong(input: SongInput): Result<Song> {
  const diagnostics = new DiagnosticCollector();
  const subject = { songId: input.id, songName: input.name };

  if (input.id.trim() === '') {
    diagnostics.error('SONG_ID_REQUIRED', 'A música precisa de um identificador.', subject);
  }
  if (input.name.trim() === '') {
    diagnostics.error('SONG_NAME_REQUIRED', 'A música precisa de um nome.', {
      ...subject,
      field: 'name',
    });
  }
  if (input.vs === undefined && input.click === undefined) {
    diagnostics.error(
      'SONG_AUDIO_REQUIRED',
      `A música "${input.name}" precisa de um VS ou de um click.`,
      subject,
    );
  }
  if (input.vs !== undefined && input.click !== undefined) {
    diagnostics.error(
      'SONG_AUDIO_CONFLICT',
      `A música "${input.name}" tem VS e click ao mesmo tempo: informe apenas um dos dois.`,
      subject,
    );
  }
  if (diagnostics.hasErrors) {
    return fail(diagnostics.toArray());
  }

  if (input.vs !== undefined) {
    return succeed({ kind: 'vs', id: input.id, name: input.name, vs: input.vs });
  }
  // Sem erros, se não há VS então há click.
  return succeed({ kind: 'click', id: input.id, name: input.name, click: input.click as AudioRef });
}
