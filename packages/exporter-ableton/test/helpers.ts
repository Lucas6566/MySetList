import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  createSong,
  fail,
  planProject,
  setlistOf,
  succeed,
  createDiagnostic,
  type ProjectPlan,
  type Result,
  type Song,
} from '@mysetlist/core';
import { afterAll } from 'vitest';
import type { AudioFacts, AudioFactsSource } from '../src/index.js';

export interface BaseTrack {
  /** Texto de `UserName` (e de `EffectiveName`, que o Live preenche igual). */
  readonly name: string;
  /** Clips (já em XML) que a track traz no Arrangement. */
  readonly clips?: string;
}

export interface BaseOptions {
  readonly tempo?: number;
  readonly tracks?: readonly BaseTrack[];
  /** Eventos extras de automação do tempo (`Time`/`Value`), além do evento inicial. */
  readonly tempoAutomation?: readonly { time: number; value: number }[];
  readonly major?: string;
  readonly minor?: string;
  readonly creator?: string;
}

/** Atributos com aspas simples e entidades, como o Live grava (ex.: `ViewData`). */
const VIEW_DATA = `<ViewData Value='{"modo": "tocar", "notas": [36]}' />`;

/**
 * Projeto-base mínimo no esquema do Live 12, escrito à mão: só a estrutura que o exportador lê
 * (tempo da master, tracks de áudio com `Events` na `MainSequencer` e na `FreezeSequencer`) mais
 * algo "vizinho" para provar que o resto passa intacto (retorno, `ViewData`, acentos).
 */
export function baseXml(options: BaseOptions = {}): string {
  const {
    tempo = 120,
    tracks = [{ name: 'VS' }, { name: 'Click' }],
    tempoAutomation = [],
    major = '5',
    minor = '12.0_12117',
    creator = 'Ableton Live 12.1d1',
  } = options;

  const audioTracks = tracks
    .map(
      (track, index) => `\t\t\t<AudioTrack Id="${index + 8}">
\t\t\t\t<Name>
\t\t\t\t\t<EffectiveName Value="${track.name}" />
\t\t\t\t\t<UserName Value="${track.name}" />
\t\t\t\t</Name>
\t\t\t\t${VIEW_DATA}
\t\t\t\t<DeviceChain>
\t\t\t\t\t<MainSequencer>
\t\t\t\t\t\t<Sample>
\t\t\t\t\t\t\t<ArrangerAutomation>
\t\t\t\t\t\t\t\t${track.clips === undefined ? '<Events />' : `<Events>${track.clips}</Events>`}
\t\t\t\t\t\t\t</ArrangerAutomation>
\t\t\t\t\t\t</Sample>
\t\t\t\t\t</MainSequencer>
\t\t\t\t\t<FreezeSequencer>
\t\t\t\t\t\t<Sample>
\t\t\t\t\t\t\t<ArrangerAutomation>
\t\t\t\t\t\t\t\t<Events />
\t\t\t\t\t\t\t</ArrangerAutomation>
\t\t\t\t\t\t</Sample>
\t\t\t\t\t</FreezeSequencer>
\t\t\t\t</DeviceChain>
\t\t\t</AudioTrack>`,
    )
    .join('\n');

  const events = [{ time: -63072000, value: tempo }, ...tempoAutomation]
    .map((event) => `<FloatEvent Time="${event.time}" Value="${event.value}" />`)
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<Ableton MajorVersion="${major}" MinorVersion="${minor}" SchemaChangeCount="10" Creator="${creator}" Revision="abc123">
\t<LiveSet>
\t\t<NextPointeeId Value="100" />
\t\t<Tracks>
${audioTracks}
\t\t\t<ReturnTrack Id="2">
\t\t\t\t<Name>
\t\t\t\t\t<EffectiveName Value="A-Reverb &amp; Delay çã" />
\t\t\t\t\t<UserName Value="" />
\t\t\t\t</Name>
\t\t\t</ReturnTrack>
\t\t</Tracks>
\t\t<MainTrack>
\t\t\t<DeviceChain>
\t\t\t\t<Mixer>
\t\t\t\t\t<Tempo>
\t\t\t\t\t\t<Manual Value="${tempo}" />
\t\t\t\t\t\t<AutomationTarget Id="8" />
\t\t\t\t\t</Tempo>
\t\t\t\t</Mixer>
\t\t\t</DeviceChain>
\t\t\t<AutomationEnvelopes>
\t\t\t\t<Envelopes>
\t\t\t\t\t<AutomationEnvelope Id="1">
\t\t\t\t\t\t<EnvelopeTarget>
\t\t\t\t\t\t\t<PointeeId Value="8" />
\t\t\t\t\t\t</EnvelopeTarget>
\t\t\t\t\t\t<Automation>
\t\t\t\t\t\t\t<Events>${events}</Events>
\t\t\t\t\t\t</Automation>
\t\t\t\t\t</AutomationEnvelope>
\t\t\t\t</Envelopes>
\t\t\t</AutomationEnvelopes>
\t\t</MainTrack>
\t</LiveSet>
</Ableton>
`;
}

/** Um `.als` é o XML comprimido com gzip. */
export function alsBytes(xml: string): Buffer {
  return gzipSync(Buffer.from(xml, 'utf8'));
}

/** Pasta temporária com espaços e acentos no nome, apagada ao final dos testes do arquivo. */
export function useTempDir(name = 'Músicas de teste') {
  const root = mkdtempSync(join(tmpdir(), 'mysetlist-als-'));
  const path = join(root, name);
  mkdirSync(path, { recursive: true });
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  return {
    path,
    write(file: string, data: Buffer | string): string {
      const full = join(path, file);
      mkdirSync(join(full, '..'), { recursive: true });
      writeFileSync(full, data);
      return full;
    },
  };
}

/** Sonda falsa: devolve as características configuradas pelo nome do arquivo e anota as chamadas. */
export function fakeProbe(
  facts: Record<string, AudioFacts | { code: string; message: string }>,
): AudioFactsSource & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async probe(path: string): Promise<Result<AudioFacts>> {
      calls.push(path);
      const outcome = facts[basename(path)];
      if (outcome === undefined) throw new Error(`sonda falsa sem resultado para ${basename(path)}`);
      if ('code' in outcome) return fail([createDiagnostic('error', outcome.code, outcome.message, { path })]);
      return succeed(outcome);
    },
  };
}

export interface SongSpec {
  readonly id: string;
  readonly name?: string;
  readonly vs?: { path: string; durationSeconds: number };
  readonly click?: { path: string; durationSeconds: number };
}

export function songOf(spec: SongSpec): Song {
  const created = createSong({ id: spec.id, name: spec.name ?? `Música ${spec.id}`, vs: spec.vs, click: spec.click });
  if (!created.ok) throw new Error(`Música de teste inválida: ${created.diagnostics.map((d) => d.code).join(', ')}`);
  return created.value;
}

export function planOf(...songs: SongSpec[]): ProjectPlan {
  const planned = planProject(setlistOf(songs.map(songOf)));
  if (!planned.ok) throw new Error(`Plano de teste inválido: ${planned.diagnostics.map((d) => d.code).join(', ')}`);
  return planned.value;
}
