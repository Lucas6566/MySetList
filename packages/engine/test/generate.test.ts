import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import {
  createDiagnostic,
  fail,
  succeed,
  type ExportProgress,
  type ProjectExporter,
  type ProjectPlan,
  type Result,
} from '@mysetlist/core';
import type { AudioInfo, AudioProbe } from '@mysetlist/inputs';
import { afterAll, describe, expect, it } from 'vitest';
import { generateProject, type GenerateProgress } from '../src/index.js';

const root = mkdtempSync(join(tmpdir(), 'mysetlist-engine-'));
const folder = join(root, 'Músicas de teste');
mkdirSync(folder, { recursive: true });
afterAll(() => rmSync(root, { recursive: true, force: true }));

const file = (name: string) => {
  const path = join(folder, name);
  writeFileSync(path, 'x');
  return path;
};

/** Sonda falsa: duração pelo nome do arquivo, ou o erro configurado. */
function fakeProbe(outcomes: Record<string, number | { code: string; message: string }>): AudioProbe {
  return {
    async probe(path: string): Promise<Result<AudioInfo>> {
      const outcome = outcomes[basename(path)];
      if (outcome === undefined) throw new Error(`sonda falsa sem resultado para ${basename(path)}`);
      if (typeof outcome === 'number') {
        return succeed({ durationSeconds: outcome, sampleRate: 44100, channels: 2, container: 'WAVE' });
      }
      return fail([createDiagnostic('error', outcome.code, `${outcome.message}: ${path}`, { path })]);
    },
  };
}

interface FakeOptions {
  readonly target: string;
}

/** Exportador falso: anota o que recebeu e devolve o resultado configurado. */
function fakeExporter(behavior: { check?: Result<void>; export?: Result<{ written: string }> } = {}) {
  const calls = { check: [] as FakeOptions[], export: [] as { plan: ProjectPlan; options: FakeOptions }[] };
  const exporter: ProjectExporter<FakeOptions, { written: string }> = {
    async check(options) {
      calls.check.push(options);
      return behavior.check ?? succeed(undefined);
    },
    async export(plan, options, onProgress?: (event: ExportProgress) => void) {
      calls.export.push({ plan, options });
      onProgress?.({ kind: 'copying', file: 'a.wav', index: 1, total: 1 });
      return behavior.export ?? succeed({ written: options.target });
    },
  };
  return { exporter, calls };
}

const options: FakeOptions = { target: 'C:/saida/Projeto' };

describe('Gerar a partir da setlist', () => {
  it('valida, planeja em sequência e exporta, devolvendo plano e resultado do exportador', async () => {
    const vs = file('Aleluia.wav');
    const click = file('120.mp3');
    const { exporter, calls } = fakeExporter();

    const result = await generateProject(
      {
        songs: [
          { id: 'm1', name: 'Aleluia', vs },
          { id: 'm2', name: 'Pad em Ré', click },
        ],
        exportOptions: options,
      },
      { probe: fakeProbe({ 'Aleluia.wav': 200, '120.mp3': 768 }), exporter },
    );

    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    if (!result.ok) return;
    expect(result.value.output).toEqual({ written: 'C:/saida/Projeto' });
    expect(result.value.plan.markers.map((m) => [m.name, m.startSeconds])).toEqual([
      ['Aleluia', 0],
      ['Pad em Ré', 200],
    ]);
    expect(calls.export).toHaveLength(1);
    expect(calls.export[0]?.options).toBe(options);
    expect(calls.export[0]?.plan).toBe(result.value.plan);
  });

  it('informa o andamento: conferência, exportação e a cópia vinda do exportador', async () => {
    const vs = file('Santo.wav');
    const { exporter } = fakeExporter();
    const events: GenerateProgress[] = [];

    await generateProject(
      { songs: [{ id: 'm1', name: 'Santo', vs }], exportOptions: options },
      { probe: fakeProbe({ 'Santo.wav': 100 }), exporter, onProgress: (event) => events.push(event) },
    );

    expect(events).toEqual([
      { kind: 'resolving', songCount: 1 },
      { kind: 'exporting' },
      { kind: 'copying', file: 'a.wav', index: 1, total: 1 },
    ]);
  });

  it('funciona sem observador de progresso', async () => {
    const vs = file('Sem observador.wav');
    const { exporter } = fakeExporter();
    const result = await generateProject(
      { songs: [{ id: 'm1', name: 'S', vs }], exportOptions: options },
      { probe: fakeProbe({ 'Sem observador.wav': 10 }), exporter },
    );
    expect(result.ok).toBe(true);
  });
});

describe('Problemas de todas as etapas voltam juntos, sem exportar nada', () => {
  it('erros nas músicas e no exportador (projeto-base) aparecem na mesma resposta', async () => {
    const six = file('seis-canais.wav');
    const { exporter, calls } = fakeExporter({
      check: fail([createDiagnostic('error', 'BASE_NOT_FOUND', 'O projeto-base não foi encontrado: base.als')]),
    });

    const result = await generateProject(
      {
        songs: [
          { id: 'm1', name: 'Primeira', vs: join(folder, 'nao-existe.wav') },
          { id: 'm2', name: 'Segunda', click: six },
        ],
        exportOptions: options,
      },
      {
        probe: fakeProbe({ 'seis-canais.wav': { code: 'TOO_MANY_CHANNELS', message: 'O áudio tem 6 canais' } }),
        exporter,
      },
    );

    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => [d.code, d.subject?.songName])).toEqual([
      ['FILE_NOT_FOUND', 'Primeira'],
      ['TOO_MANY_CHANNELS', 'Segunda'],
      ['BASE_NOT_FOUND', undefined],
    ]);
    expect(calls.export).toEqual([]);
  });

  it('só o exportador com problema: erro do base, sem exportar', async () => {
    const vs = file('ok.wav');
    const { exporter, calls } = fakeExporter({
      check: fail([createDiagnostic('error', 'TRACK_NOT_FOUND', 'Falta a track "Click"')]),
    });
    const result = await generateProject(
      { songs: [{ id: 'm1', name: 'A', vs }], exportOptions: options },
      { probe: fakeProbe({ 'ok.wav': 10 }), exporter },
    );
    expect(result.diagnostics.map((d) => d.code)).toEqual(['TRACK_NOT_FOUND']);
    expect(calls.export).toEqual([]);
  });

  it('só as músicas com problema: o exportador ainda é conferido, mas nada é exportado', async () => {
    const { exporter, calls } = fakeExporter();
    const result = await generateProject(
      { songs: [{ id: 'm1', name: 'A', vs: join(folder, 'sumiu.wav') }], exportOptions: options },
      { probe: fakeProbe({}), exporter },
    );
    expect(result.ok).toBe(false);
    expect(calls.check).toHaveLength(1);
    expect(calls.export).toEqual([]);
  });

  it('setlist vazia é recusada e nada é exportado', async () => {
    const { exporter, calls } = fakeExporter();
    const result = await generateProject({ songs: [], exportOptions: options }, { probe: fakeProbe({}), exporter });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['EMPTY_SETLIST']);
    expect(calls.export).toEqual([]);
  });

  it('falha do exportador ao escrever volta como erro, junto com os avisos das etapas anteriores', async () => {
    const vs = file('escreve.wav');
    const { exporter } = fakeExporter({
      export: fail([createDiagnostic('error', 'AUDIO_COPY_FAILED', 'Não foi possível copiar o áudio')]),
    });
    const result = await generateProject(
      { songs: [{ id: 'm1', name: 'A', vs }], exportOptions: options },
      { probe: fakeProbe({ 'escreve.wav': 10 }), exporter },
    );
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['AUDIO_COPY_FAILED']);
  });

  it('avisos do exportador chegam ao resultado de sucesso', async () => {
    const vs = file('aviso.wav');
    const { exporter } = fakeExporter({
      export: succeed({ written: 'x' }, [createDiagnostic('warning', 'GAIN_IGNORED', 'O ganho foi ignorado')]),
    });
    const result = await generateProject(
      { songs: [{ id: 'm1', name: 'A', vs }], exportOptions: options },
      { probe: fakeProbe({ 'aviso.wav': 10 }), exporter },
    );
    expect(result.ok).toBe(true);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['GAIN_IGNORED']);
  });
});
