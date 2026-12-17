import { describe, expect, it } from 'vitest';
import { addSong, createSong, emptySetlist, moveSong, removeSong, setlistOf } from '../src/index.js';
import { audio, song } from './helpers.js';

const a = song('a', { vs: 100 });
const b = song('b', { vs: 100 });
const c = song('c', { vs: 100 });

function ids(setlist: { songs: readonly { id: string }[] }): string[] {
  return setlist.songs.map((s) => s.id);
}

describe('Setlist é uma lista ordenada de músicas', () => {
  it('adiciona a música ao final', () => {
    const result = addSong(setlistOf([a, b]), c);
    expect(result.ok).toBe(true);
    if (result.ok) expect(ids(result.value)).toEqual(['a', 'b', 'c']);
  });

  it('remove a segunda de três preservando a ordem das demais', () => {
    const result = removeSong(setlistOf([a, b, c]), 'b');
    expect(result.ok).toBe(true);
    if (result.ok) expect(ids(result.value)).toEqual(['a', 'c']);
  });

  it('move a terceira para a primeira posição', () => {
    const result = moveSong(setlistOf([a, b, c]), 'c', 0);
    expect(result.ok).toBe(true);
    if (result.ok) expect(ids(result.value)).toEqual(['c', 'a', 'b']);
  });

  it('move uma música para o final', () => {
    const result = moveSong(setlistOf([a, b, c]), 'a', 2);
    expect(result.ok).toBe(true);
    if (result.ok) expect(ids(result.value)).toEqual(['b', 'c', 'a']);
  });

  it('falha ao remover música inexistente e não altera a setlist', () => {
    const original = setlistOf([a, b]);
    const result = removeSong(original, 'zzz');
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('SONG_NOT_FOUND');
    expect(result.diagnostics[0]?.subject?.songId).toBe('zzz');
    expect(ids(original)).toEqual(['a', 'b']);
  });

  it('falha ao mover para uma posição que não existe', () => {
    const result = moveSong(setlistOf([a, b]), 'a', 5);
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('INVALID_POSITION');
  });

  it('falha ao mover música inexistente', () => {
    const result = moveSong(setlistOf([a]), 'zzz', 0);
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('SONG_NOT_FOUND');
  });

  it('não permite dois identificadores iguais', () => {
    const result = addSong(setlistOf([a]), a);
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('DUPLICATE_SONG_ID');
  });

  it('é imutável: as operações não alteram a setlist original', () => {
    const original = setlistOf([a, b]);
    addSong(original, c);
    removeSong(original, 'a');
    moveSong(original, 'b', 0);
    expect(ids(original)).toEqual(['a', 'b']);
    expect(ids(emptySetlist())).toEqual([]);
  });
});

describe('Cada música tem VS ou click, nunca os dois', () => {
  it('aceita música com VS e sem click', () => {
    const result = createSong({ id: 'x', name: 'X', vs: audio('vs.wav', 200) });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.kind).toBe('vs');
      expect(result.value.kind === 'vs' && result.value.vs.path).toBe('vs.wav');
    }
  });

  it('aceita música só com click', () => {
    const result = createSong({ id: 'x', name: 'X', click: audio('click.wav', 960) });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.kind).toBe('click');
      expect(result.value.kind === 'click' && result.value.click.path).toBe('click.wav');
    }
  });

  it('recusa música sem VS e sem click', () => {
    const result = createSong({ id: 'x', name: 'Aleluia' });
    expect(result.ok).toBe(false);
    const diagnostic = result.diagnostics.find((d) => d.code === 'SONG_AUDIO_REQUIRED');
    expect(diagnostic?.message).toContain('precisa de um VS ou de um click');
    expect(diagnostic?.subject?.songName).toBe('Aleluia');
  });

  it('recusa música com VS e click ao mesmo tempo', () => {
    const result = createSong({
      id: 'x',
      name: 'Aleluia',
      vs: audio('vs.wav', 200),
      click: audio('click.wav', 200),
    });
    expect(result.ok).toBe(false);
    const diagnostic = result.diagnostics.find((d) => d.code === 'SONG_AUDIO_CONFLICT');
    expect(diagnostic?.message).toContain('apenas um dos dois');
    expect(diagnostic?.subject?.songName).toBe('Aleluia');
  });

  it('recusa música sem nome e informa todos os problemas de uma vez', () => {
    const result = createSong({ id: 'x', name: '  ' });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code).sort()).toEqual(['SONG_AUDIO_REQUIRED', 'SONG_NAME_REQUIRED']);
  });
});
