import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll } from 'vitest';

/** Gera um WAV PCM silencioso em memória. */
export function makeWav(options: { channels?: number; sampleRate?: number; seconds?: number; bits?: number } = {}): Buffer {
  const { channels = 2, sampleRate = 44100, seconds = 10, bits = 16 } = options;
  const frames = Math.round(sampleRate * seconds);
  const blockAlign = (channels * bits) / 8;
  const dataSize = frames * blockAlign;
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

/** Pasta temporária com espaços e acentos no nome, apagada ao final dos testes do arquivo. */
export function useTempDir(name = 'Músicas de teste'): { path: string; write(file: string, data: Buffer | string): string } {
  const root = mkdtempSync(join(tmpdir(), 'mysetlist-'));
  const path = join(root, name);
  mkdirSync(path, { recursive: true });
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  return {
    path,
    write(file, data) {
      const full = join(path, file);
      writeFileSync(full, data);
      return full;
    },
  };
}
