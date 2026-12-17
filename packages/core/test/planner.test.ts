import { describe, expect, it } from 'vitest';
import { createSong, emptySetlist, moveSong, planSetlist, setlistOf } from '../src/index.js';
import { audio, song } from './helpers.js';

function plan(songs: ReturnType<typeof song>[]) {
  const result = planSetlist(setlistOf(songs));
  if (!result.ok) throw new Error(result.diagnostics.map((d) => d.code).join(', '));
  return result.value;
}

describe('Músicas ficam em sequência, sem intervalo', () => {
  it('põe uma música de 200 s e outra de 180 s em 0 s e 200 s', () => {
    const result = plan([song('a', { vs: 200 }), song('b', { vs: 180 })]);
    expect(result.songs.map((s) => s.startSeconds)).toEqual([0, 200]);
    expect(result.totalDurationSeconds).toBe(380);
  });

  it('reordenar muda as posições', () => {
    const setlist = setlistOf([song('a', { vs: 200 }), song('b', { vs: 180 })]);
    const moved = moveSong(setlist, 'b', 0);
    if (!moved.ok) throw new Error('mover falhou');
    const result = planSetlist(moved.value);
    if (!result.ok) throw new Error('planejar falhou');
    expect(result.value.songs.map((s) => [s.song.id, s.startSeconds])).toEqual([
      ['b', 0],
      ['a', 180],
    ]);
  });

  it('não alinha a compasso: usa exatamente o fim da música anterior', () => {
    const result = plan([song('a', { vs: 123.456 }), song('b', { click: 10 })]);
    expect(result.songs[1]?.startSeconds).toBe(123.456);
  });

  it('mistura músicas com VS e só com click na mesma sequência', () => {
    const result = plan([song('a', { vs: 200 }), song('b', { click: 960 }), song('c', { vs: 180 })]);
    expect(result.songs.map((s) => s.startSeconds)).toEqual([0, 200, 1160]);
  });
});

describe('Duração da música é a duração do seu áudio', () => {
  it('música com VS ocupa a duração do VS e a próxima começa ali', () => {
    const result = plan([song('a', { vs: 200.0 }), song('b', { click: 10 })]);
    expect(result.songs[0]?.durationSeconds).toBe(200.0);
    expect(result.songs[1]?.startSeconds).toBe(200.0);
  });

  it('música só com click ocupa a duração do click', () => {
    const result = plan([song('a', { click: 960 })]);
    expect(result.songs[0]?.durationSeconds).toBe(960);
  });
});

describe('Planejamento é determinístico e rejeita entradas inválidas', () => {
  it('a mesma entrada produz o mesmo plano', () => {
    const setlist = setlistOf([song('a', { vs: 200 }), song('b', { click: 960 })]);
    expect(planSetlist(setlist)).toEqual(planSetlist(setlist));
  });

  it('recusa setlist vazia', () => {
    const result = planSetlist(emptySetlist());
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('EMPTY_SETLIST');
    expect(result.diagnostics[0]?.message).toContain('vazia');
  });

  it('recusa duração zero do click identificando música e campo', () => {
    const result = planSetlist(setlistOf([song('a', { name: 'Aleluia', click: 0 })]));
    expect(result.ok).toBe(false);
    const diagnostic = result.diagnostics[0];
    expect(diagnostic?.code).toBe('INVALID_DURATION');
    expect(diagnostic?.subject).toMatchObject({ songId: 'a', songName: 'Aleluia', field: 'click' });
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -5, 0])('recusa duração %s do VS', (value) => {
    const bad = createSong({ id: 'a', name: 'A', vs: audio('v.wav', value) });
    if (!bad.ok) throw new Error('música de teste inválida');
    const result = planSetlist(setlistOf([bad.value]));
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.subject?.field).toBe('vs');
  });

  it('recusa ids repetidos numa setlist montada sem passar por addSong', () => {
    const result = planSetlist(setlistOf([song('a', { vs: 10 }), song('b', { vs: 10 }), song('a', { click: 10 })]));
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['DUPLICATE_SONG_ID']);
    expect(result.diagnostics[0]?.subject?.songId).toBe('a');
  });

  it('informa todos os problemas de uma vez', () => {
    const result = planSetlist(setlistOf([song('a', { click: 0 }), song('b', { vs: -1 })]));
    expect(result.ok).toBe(false);
    expect(result.diagnostics).toHaveLength(2);
  });
});
