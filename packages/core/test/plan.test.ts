import { describe, expect, it } from 'vitest';
import { planProject, setlistOf, type PlanOptions, type ProjectPlan } from '../src/index.js';
import { song } from './helpers.js';

function build(songs: ReturnType<typeof song>[], options: PlanOptions = {}): ProjectPlan {
  const result = planProject(setlistOf(songs), options);
  if (!result.ok) throw new Error(result.diagnostics.map((d) => d.code).join(', '));
  return result.value;
}

describe('Plano é independente de DAW e expresso em segundos', () => {
  it('registra a segunda música em 200 s, sem conversão para beats', () => {
    const plan = build([song('a', { vs: 200 }), song('b', { vs: 100 })]);
    expect(plan.tracks[0].clips[1]?.startSeconds).toBe(200);
  });

  it('não carrega nada específico de DAW', () => {
    const plan = build([song('a', { vs: 10 })]);
    const text = JSON.stringify(plan).toLowerCase();
    for (const forbidden of ['beat', 'ableton', 'reaper', 'pointee']) {
      expect(text).not.toContain(forbidden);
    }
  });
});

describe('Plano tem uma track de VS e uma de Click', () => {
  it('duas músicas com VS: dois clips de VS e nenhum de click', () => {
    const plan = build([song('a', { vs: 10 }), song('b', { vs: 10 })]);
    expect(plan.tracks.map((t) => t.role)).toEqual(['vs', 'click']);
    expect(plan.tracks[0].clips).toHaveLength(2);
    expect(plan.tracks[1].clips).toHaveLength(0);
  });

  it('música só com click entre duas com VS: trechos consecutivos, um por música', () => {
    const plan = build([song('a', { vs: 200 }), song('b', { click: 960 }), song('c', { vs: 180 })]);
    expect(plan.tracks[0].clips.map((c) => [c.songId, c.startSeconds])).toEqual([
      ['a', 0],
      ['c', 1160],
    ]);
    expect(plan.tracks[1].clips.map((c) => [c.songId, c.startSeconds])).toEqual([['b', 200]]);
  });

  it('cada música gera um único clip', () => {
    const plan = build([song('a', { vs: 10 }), song('b', { click: 10 }), song('c', { vs: 10 })]);
    const total = plan.tracks[0].clips.length + plan.tracks[1].clips.length;
    expect(total).toBe(3);
  });
});

describe('Clip referencia o arquivo original e a duração', () => {
  it('traz caminho de origem, início e duração do áudio', () => {
    const plan = build([song('a', { vs: 180 })]);
    expect(plan.tracks[0].clips[0]).toEqual({
      songId: 'a',
      sourcePath: 'C:/vs/a.wav',
      startSeconds: 0,
      durationSeconds: 180,
    });
  });
});

describe('Marcador por música', () => {
  it('um marcador por música, com nome e início, na ordem da setlist', () => {
    const plan = build([song('a', { name: 'A', vs: 100 }), song('b', { name: 'B', click: 50 })]);
    expect(plan.markers).toEqual([
      { songId: 'a', name: 'A', startSeconds: 0 },
      { songId: 'b', name: 'B', startSeconds: 100 },
    ]);
  });
});

describe('Ganho e saída são opcionais e vazios significam manter o base', () => {
  it('sem configuração, nenhum clip tem ganho e nenhuma track tem saída', () => {
    const plan = build([song('a', { vs: 10 }), song('b', { click: 10 })]);
    for (const track of plan.tracks) {
      expect(track.output).toBeUndefined();
      expect('output' in track).toBe(false);
      for (const clip of track.clips) expect('gainDb' in clip).toBe(false);
    }
  });

  it('ganho informado vale só para o clip da música indicada', () => {
    const plan = build([song('a', { vs: 10 }), song('b', { click: 10 }), song('c', { click: 10 })], {
      gains: [{ songId: 'b', role: 'click', gainDb: -3 }],
    });
    expect(plan.tracks[1].clips.find((c) => c.songId === 'b')?.gainDb).toBe(-3);
    expect(plan.tracks[1].clips.find((c) => c.songId === 'c')?.gainDb).toBeUndefined();
    expect(plan.tracks[0].clips.every((c) => c.gainDb === undefined)).toBe(true);
  });

  it('saída informada vale só para a track indicada', () => {
    const plan = build([song('a', { vs: 10 })], {
      outputs: { click: { kind: 'stereoPair', pair: 2 } },
    });
    expect(plan.tracks[1].output).toEqual({ kind: 'stereoPair', pair: 2 });
    expect(plan.tracks[0].output).toBeUndefined();
  });

  it('recusa ganho para música inexistente ou para o tipo de clip que ela não tem', () => {
    const result = planProject(setlistOf([song('a', { vs: 10 })]), {
      gains: [
        { songId: 'zzz', role: 'click', gainDb: -3 },
        { songId: 'a', role: 'click', gainDb: -3 },
      ],
    });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['GAIN_TARGET_NOT_FOUND', 'GAIN_TARGET_NOT_FOUND']);
  });

  it('recusa dois ganhos para o mesmo clip em vez de manter só o último', () => {
    const result = planProject(setlistOf([song('a', { vs: 10 })]), {
      gains: [
        { songId: 'a', role: 'vs', gainDb: -3 },
        { songId: 'a', role: 'vs', gainDb: -6 },
      ],
    });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['DUPLICATE_GAIN']);
    expect(result.diagnostics[0]?.subject).toMatchObject({ songId: 'a', field: 'vs' });
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('recusa o par de saída %s', (pair) => {
    const result = planProject(setlistOf([song('a', { vs: 10 })]), {
      outputs: { vs: { kind: 'stereoPair', pair } },
    });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['INVALID_OUTPUT_ROUTE']);
    expect(result.diagnostics[0]?.subject?.field).toBe('vs');
  });

  it('aceita o par de saída 1 (a primeira saída estéreo)', () => {
    const plan = build([song('a', { vs: 10 })], { outputs: { vs: { kind: 'stereoPair', pair: 1 } } });
    expect(plan.tracks[0].output).toEqual({ kind: 'stereoPair', pair: 1 });
  });

  it('propaga os erros do planejamento', () => {
    const result = planProject(setlistOf([]));
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('EMPTY_SETLIST');
  });
});
