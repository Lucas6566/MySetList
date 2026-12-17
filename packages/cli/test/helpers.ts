import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll } from 'vitest';
import type { CliIo } from '../src/run.js';

/** Gera um WAV PCM silencioso em memória. */
export function makeWav(seconds: number, sampleRate = 44100): Buffer {
  const channels = 2;
  const bits = 16;
  const blockAlign = (channels * bits) / 8;
  const dataSize = Math.round(sampleRate * seconds) * blockAlign;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * blockAlign, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bits, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  return buffer;
}

/** Projeto-base mínimo no esquema do Live 12: tempo fixo na master e as tracks "VS" e "Click", vazias. */
export function baseXml(): string {
  const track = (name: string, id: number) => `<AudioTrack Id="${id}">
  <Name><EffectiveName Value="${name}" /><UserName Value="${name}" /></Name>
  <DeviceChain><MainSequencer><Sample><ArrangerAutomation><Events /></ArrangerAutomation></Sample></MainSequencer></DeviceChain>
</AudioTrack>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<Ableton MajorVersion="5" MinorVersion="12.0_12117" SchemaChangeCount="10" Creator="Ableton Live 12.1d1" Revision="abc123">
  <LiveSet>
    <NextPointeeId Value="100" />
    <Tracks>${track('VS', 8)}${track('Click', 9)}</Tracks>
    <MainTrack>
      <DeviceChain><Mixer><Tempo><Manual Value="120" /><AutomationTarget Id="8" /></Tempo></Mixer></DeviceChain>
    </MainTrack>
  </LiveSet>
</Ableton>
`;
}

/** Pasta temporária (com espaço e acento no nome) apagada ao fim dos testes do arquivo. */
export function useTempDir(name = 'Culto de Domingo') {
  const root = mkdtempSync(join(tmpdir(), 'mysetlist-cli-'));
  const path = join(root, name);
  mkdirSync(path, { recursive: true });
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  return {
    path,
    /** Grava um arquivo (criando as pastas) e devolve o caminho completo. */
    write(file: string, data: Buffer | string): string {
      const full = join(path, file);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, data);
      return full;
    },
    writeJson(file: string, data: unknown): string {
      return this.write(file, JSON.stringify(data, null, 2));
    },
    writeBase(file = 'base.als'): string {
      return this.write(file, gzipSync(Buffer.from(baseXml(), 'utf8')));
    },
  };
}

/** Entrada/saída do comando capturadas em texto. */
export function captureIo(cwd: string): CliIo & { readonly out: string; readonly err: string } {
  let out = '';
  let err = '';
  return {
    cwd,
    stdout: (text) => void (out += text),
    stderr: (text) => void (err += text),
    get out() {
      return out;
    },
    get err() {
      return err;
    },
  };
}
