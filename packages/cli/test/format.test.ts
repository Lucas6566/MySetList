import { createDiagnostic, createSong, planProject, setlistOf, type ProjectPlan } from '@mysetlist/core';
import { describe, expect, it } from 'vitest';
import { formatDiagnostics, formatSummary, formatTime } from '../src/format.js';

function planOf(...songs: { id: string; name: string; vs?: number; click?: number }[]): ProjectPlan {
  const created = songs.map((song) => {
    const result = createSong({
      id: song.id,
      name: song.name,
      ...(song.vs === undefined ? {} : { vs: { path: `/${song.id}-vs.wav`, durationSeconds: song.vs } }),
      ...(song.click === undefined ? {} : { click: { path: `/${song.id}-click.mp3`, durationSeconds: song.click } }),
    });
    if (!result.ok) throw new Error('música de teste inválida');
    return result.value;
  });
  const planned = planProject(setlistOf(created));
  if (!planned.ok) throw new Error('plano de teste inválido');
  return planned.value;
}

describe('formatTime', () => {
  it('escreve m:ss, descartando os decimais', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(59.99)).toBe('0:59');
    expect(formatTime(233.42)).toBe('3:53');
    expect(formatTime(3 * 60 * 60 + 5)).toBe('180:05');
  });

  it('nunca escreve tempo negativo', () => {
    expect(formatTime(-3)).toBe('0:00');
  });
});

describe('formatDiagnostics', () => {
  it('sem diagnósticos não escreve nada', () => {
    expect(formatDiagnostics([])).toBe('');
  });

  it('põe o que é geral primeiro e agrupa o resto por música, na ordem em que aparecem', () => {
    const text = formatDiagnostics([
      createDiagnostic('error', 'FILE_NOT_FOUND', 'Música "Santo" (VS): arquivo não encontrado: C:/x/santo.wav', { songId: 'm2', songName: 'Santo', field: 'vs' }),
      createDiagnostic('error', 'BASE_NOT_FOUND', 'O projeto-base não foi encontrado: C:/base.als'),
      createDiagnostic('error', 'NO_AUDIO', 'Música "Aleluia" (click): sem áudio', { songId: 'm1', songName: 'Aleluia', field: 'click' }),
      createDiagnostic('warning', 'FORMAT_UNUSUAL', 'Música "Santo" (VS): taxa de amostragem incomum', { songId: 'm2', songName: 'Santo', field: 'vs' }),
    ]);

    expect(text.split('\n')).toEqual([
      'Não foi possível gerar o projeto: 3 erros e 1 aviso.',
      '',
      'Geral',
      '  - erro: O projeto-base não foi encontrado: C:/base.als',
      '',
      'Música "Santo"',
      '  - erro (VS): arquivo não encontrado: C:/x/santo.wav',
      '  - aviso (VS): taxa de amostragem incomum',
      '',
      'Música "Aleluia"',
      '  - erro (click): sem áudio',
      '',
    ]);
  });

  it('o prefixo só é tirado quando é o da própria música', () => {
    const text = formatDiagnostics([
      createDiagnostic('error', 'X', 'Música "Outra" (VS): algo', { songId: 'm1', songName: 'Esta', field: 'vs' }),
    ]);
    expect(text).toContain('  - erro (VS): Música "Outra" (VS): algo');
  });

  it('nomes com caracteres especiais de expressão regular funcionam', () => {
    const text = formatDiagnostics([
      createDiagnostic('error', 'X', 'Música "Santo (ao vivo) [2]" (VS): faltou', { songId: 'm1', songName: 'Santo (ao vivo) [2]', field: 'vs' }),
    ]);
    expect(text).toContain('  - erro (VS): faltou');
  });

  it('duas músicas com o mesmo nome continuam em grupos separados', () => {
    const text = formatDiagnostics([
      createDiagnostic('error', 'X', 'Música "Santo" (VS): primeiro', { songId: 'm1', songName: 'Santo', field: 'vs' }),
      createDiagnostic('error', 'X', 'Música "Santo" (click): segundo', { songId: 'm2', songName: 'Santo', field: 'click' }),
    ]);
    expect(text.match(/Música "Santo"/g)).toHaveLength(2);
  });

  it('só informações ganham um título próprio, sem dois-pontos solto', () => {
    const text = formatDiagnostics([createDiagnostic('info', 'NOTE', 'Tudo certo.')]);
    expect(text.split('\n').slice(0, 4)).toEqual(['Informações:', '', 'Geral', '  - info: Tudo certo.']);
  });

  it('só avisos não dizem que a geração falhou', () => {
    const text = formatDiagnostics([createDiagnostic('warning', 'GAIN_IGNORED', 'O ganho foi ignorado.')]);
    expect(text).not.toContain('Não foi possível');
    expect(text.split('\n')[0]).toBe('1 aviso:');
    expect(text).toContain('  - aviso: O ganho foi ignorado.');
  });
});

describe('formatSummary', () => {
  it('um plano sem músicas não quebra', () => {
    const empty: ProjectPlan = { ...planOf({ id: 'm1', name: 'A', vs: 1 }), markers: [], totalDurationSeconds: 0 };
    const text = formatSummary(empty, 'C:/saida/X.als');
    expect(text).toContain('Projeto gerado com sucesso.');
    expect(text).toContain('Duração total: 0:00');
  });

  it('mostra o arquivo do Live, o início de cada música com sua track e a duração total', () => {
    const plan = planOf(
      { id: 'm1', name: 'Aleluia', vs: 233.42 },
      { id: 'm2', name: 'Pad em Ré', click: 600 },
      { id: 'm3', name: 'Santo', vs: 200 },
    );
    const text = formatSummary(plan, 'C:/saida/Culto Project/Culto.als');
    expect(text.split('\n')).toEqual([
      'Projeto gerado com sucesso.',
      'Arquivo do Live: C:/saida/Culto Project/Culto.als',
      '',
      'Músicas na linha do tempo (início  nome  [track]):',
      '  1.  0:00  Aleluia  [VS]',
      '  2.  3:53  Pad em Ré  [Click]',
      '  3. 13:53  Santo  [VS]',
      '',
      'Duração total: 17:13',
      '',
    ]);
  });
});
