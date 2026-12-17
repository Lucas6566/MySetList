import { basename, join } from 'node:path';
import { createDiagnostic, fail, succeed, type Result } from '@mysetlist/core';
import { describe, expect, it } from 'vitest';
import { resolveSetlist, type AudioInfo, type AudioProbe } from '../src/index.js';
import { useTempDir } from './helpers.js';

const temp = useTempDir('Setlist de teste');

/** Sonda falsa: devolve a duração pelo nome do arquivo ou o erro configurado, e anota as chamadas. */
function fakeProbe(
  outcomes: Record<string, number | { code: string; message: string }>,
): AudioProbe & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async probe(path: string): Promise<Result<AudioInfo>> {
      calls.push(path);
      const outcome = outcomes[basename(path)];
      if (outcome === undefined) throw new Error(`sonda falsa sem resultado para ${basename(path)}`);
      if (typeof outcome === 'number') {
        return succeed({ durationSeconds: outcome, sampleRate: 44100, channels: 2, container: 'WAVE' });
      }
      return fail([createDiagnostic('error', outcome.code, `${outcome.message}: ${path}`, { path })]);
    },
  };
}

const exists = (name: string) => temp.write(name, 'x');

describe('Entregar músicas resolvidas quando tudo é válido', () => {
  it('traz as músicas na ordem informada, com caminho absoluto e duração do áudio', async () => {
    const vs1 = exists('Aleluia (VS).wav');
    const click2 = exists('120.mp3');
    const vs3 = exists('Santo (VS).wav');
    const probe = fakeProbe({ 'Aleluia (VS).wav': 200, '120.mp3': 768, 'Santo (VS).wav': 180 });

    const result = await resolveSetlist(
      [
        { id: 'a', name: 'Aleluia', vs: vs1 },
        { id: 'b', name: 'Pad em Ré', click: click2 },
        { id: 'c', name: 'Santo', vs: vs3 },
      ],
      { probe },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.songs.map((s) => [s.id, s.kind])).toEqual([
      ['a', 'vs'],
      ['b', 'click'],
      ['c', 'vs'],
    ]);
    const [a, b, c] = result.value.songs;
    expect(a?.kind === 'vs' && a.vs).toEqual({ path: vs1, durationSeconds: 200 });
    expect(b?.kind === 'click' && b.click).toEqual({ path: click2, durationSeconds: 768 });
    expect(c?.kind === 'vs' && c.vs.durationSeconds).toBe(180);
  });

  it('mantém a ordem mesmo com sondas que terminam fora de ordem', async () => {
    const files = ['um.wav', 'dois.wav', 'tres.wav'].map((n) => exists(n));
    const probe: AudioProbe = {
      async probe(path) {
        await new Promise((r) => setTimeout(r, path.includes('um') ? 20 : 1));
        return succeed({ durationSeconds: 10, sampleRate: 44100, channels: 2, container: 'WAVE' });
      },
    };
    const result = await resolveSetlist(
      files.map((file, i) => ({ id: `s${i}`, name: `Música ${i}`, vs: file })),
      { probe },
    );
    expect(result.ok && result.value.songs.map((s) => s.id)).toEqual(['s0', 's1', 's2']);
  });

  it('sonda cada arquivo uma só vez, mesmo usado em duas músicas', async () => {
    const click = exists('compartilhado.mp3');
    const probe = fakeProbe({ 'compartilhado.mp3': 500 });
    const result = await resolveSetlist(
      [
        { id: 'a', name: 'A', click },
        { id: 'b', name: 'B', click },
      ],
      { probe },
    );
    expect(result.ok).toBe(true);
    expect(probe.calls).toHaveLength(1);
  });
});

describe('Reportar todos os problemas de uma vez', () => {
  it('três problemas em três músicas: um erro cada, com música, campo e caminho', async () => {
    const missingVs = join(temp.path, 'VS que não existe.wav');
    const sixChannels = exists('seis-canais.wav');
    const missingClick = join(temp.path, 'click-fantasma.mp3');
    const probe = fakeProbe({
      'seis-canais.wav': { code: 'TOO_MANY_CHANNELS', message: 'O áudio tem 6 canais, mas só mono e estéreo são aceitos' },
    });

    const result = await resolveSetlist(
      [
        { id: 'a', name: 'Primeira', vs: missingVs },
        { id: 'b', name: 'Segunda', click: sixChannels },
        { id: 'c', name: 'Terceira', click: missingClick },
      ],
      { probe },
    );

    expect(result.ok).toBe(false);
    expect(result.diagnostics).toHaveLength(3);
    expect(result.diagnostics.map((d) => [d.code, d.subject?.songName, d.subject?.field])).toEqual([
      ['FILE_NOT_FOUND', 'Primeira', 'vs'],
      ['TOO_MANY_CHANNELS', 'Segunda', 'click'],
      ['FILE_NOT_FOUND', 'Terceira', 'click'],
    ]);
    expect(result.diagnostics[0]?.message).toContain('Música "Primeira" (VS)');
    expect(result.diagnostics[0]?.subject?.path).toBe(missingVs);
    expect(result.diagnostics[1]?.message).toContain('6 canais');
  });

  it('música sem VS nem click e música com os dois geram erro, sem tocar no disco', async () => {
    const vs = exists('ambos-vs.wav');
    const click = exists('ambos-click.wav');
    const probe = fakeProbe({});

    const result = await resolveSetlist(
      [
        { id: 'a', name: 'Sem áudio' },
        { id: 'b', name: 'Com os dois', vs, click },
      ],
      { probe },
    );

    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => [d.code, d.subject?.songName])).toEqual([
      ['SONG_AUDIO_REQUIRED', 'Sem áudio'],
      ['SONG_AUDIO_CONFLICT', 'Com os dois'],
    ]);
    expect(result.diagnostics[0]?.message).toContain('precisa de um VS ou de um click');
    expect(result.diagnostics[1]?.message).toContain('apenas um dos dois');
    expect(probe.calls).toEqual([]);
  });

  it('caminho em branco conta como não informado', async () => {
    const result = await resolveSetlist([{ id: 'a', name: 'A', vs: '   ', click: '' }], { probe: fakeProbe({}) });
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('SONG_AUDIO_REQUIRED');
  });

  it('espaços nas pontas do caminho (comuns ao colar) são ignorados', async () => {
    const file = exists('colado.wav');
    const probe = fakeProbe({ 'colado.wav': 42 });
    const result = await resolveSetlist([{ id: 'a', name: 'A', vs: `  ${file}\t` }], { probe });
    expect(result.ok).toBe(true);
    if (result.ok) {
      const only = result.value.songs[0];
      expect(only?.kind === 'vs' && only.vs.path).toBe(file);
    }
  });

  it('identificador em branco aponta o identificador, não "repetido"', async () => {
    const file = exists('sem-id.wav');
    const result = await resolveSetlist(
      [
        { id: '', name: 'Sem id 1', vs: file },
        { id: '  ', name: 'Sem id 2', vs: file },
      ],
      { probe: fakeProbe({ 'sem-id.wav': 10 }) },
    );
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['SONG_ID_REQUIRED', 'SONG_ID_REQUIRED']);
  });

  it('sonda que lança exceção vira erro da música e não impede os demais diagnósticos', async () => {
    const boom = exists('explode.wav');
    const missing = join(temp.path, 'faltando.wav');
    const probe: AudioProbe = {
      async probe() {
        throw new Error('falha interna da sonda');
      },
    };
    const result = await resolveSetlist(
      [
        { id: 'a', name: 'Explode', vs: boom },
        { id: 'b', name: 'Faltando', vs: missing },
      ],
      { probe },
    );
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => [d.code, d.subject?.songName])).toEqual([
      ['PROBE_FAILED', 'Explode'],
      ['FILE_NOT_FOUND', 'Faltando'],
    ]);
    expect(result.diagnostics[0]?.message).toContain('falha interna da sonda');
  });

  it('identificadores repetidos geram erro', async () => {
    const file = exists('repetido.wav');
    const result = await resolveSetlist(
      [
        { id: 'a', name: 'A', vs: file },
        { id: 'a', name: 'Outra A', vs: file },
      ],
      { probe: fakeProbe({ 'repetido.wav': 10 }) },
    );
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['DUPLICATE_SONG_ID']);
  });
});

describe('Nada segue adiante com erro bloqueante', () => {
  it('uma setlist de duas músicas com um erro não traz músicas resolvidas', async () => {
    const good = exists('boa.wav');
    const result = await resolveSetlist(
      [
        { id: 'a', name: 'Boa', vs: good },
        { id: 'b', name: 'Ruim', vs: join(temp.path, 'sumiu.wav') },
      ],
      { probe: fakeProbe({ 'boa.wav': 100 }) },
    );
    expect(result.ok).toBe(false);
    expect('value' in result).toBe(false);
    expect(result.diagnostics).toHaveLength(1);
  });
});
