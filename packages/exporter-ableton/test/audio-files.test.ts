import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyAudioFiles, copyKey, planAudioCopies, sanitizeFileName } from '../src/audio-files.js';
import { planOf, useTempDir } from './helpers.js';

const temp = useTempDir();
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

describe('Nomes seguros para o Windows', () => {
  it('troca caracteres inválidos, mantendo o resto legível', () => {
    const safe = sanitizeFileName('Santo: Eis o "Cordeiro" / Ao Vivo');
    expect(safe).not.toMatch(/[<>:"/\\|?*]/);
    expect(safe).toBe('Santo_ Eis o _Cordeiro_ _ Ao Vivo');
  });

  it('mantém acentos', () => {
    expect(sanitizeFileName('Aleluia — Ação')).toBe('Aleluia — Ação');
  });

  it('remove ponto e espaço no fim, que o Windows não aceita', () => {
    expect(sanitizeFileName('Santo...  ')).toBe('Santo');
  });

  it('evita nomes reservados do Windows', () => {
    expect(sanitizeFileName('CON')).toBe('_CON');
    expect(sanitizeFileName('lpt1')).toBe('_lpt1');
  });

  it('nome vazio usa o texto de reserva', () => {
    expect(sanitizeFileName('  ', 'Música')).toBe('Música');
    expect(sanitizeFileName('???', 'Música')).toBe('___');
    expect(sanitizeFileName('...', 'Música')).toBe('Música');
  });

  it('limita o comprimento', () => {
    expect(sanitizeFileName('a'.repeat(300)).length).toBeLessThanOrEqual(80);
  });
});

describe('Nomes dos áudios dentro do projeto', () => {
  it('segue "NN - <música> - VS|Click.<ext>" pela posição da música', () => {
    const plan = planOf(
      { id: 'a', name: 'Aleluia', vs: { path: 'C:/vs/a.wav', durationSeconds: 10 } },
      { id: 'b', name: 'Pad em Ré', click: { path: 'C:/click/120.mp3', durationSeconds: 10 } },
    );
    const names = [...planAudioCopies(plan).values()].map((copy) => copy.fileName);
    expect(names).toEqual(['01 - Aleluia - VS.wav', '02 - Pad em Ré - Click.mp3']);
  });

  it('arquivos homônimos de pastas diferentes ganham nomes diferentes', () => {
    const plan = planOf(
      { id: 'a', name: 'A', click: { path: 'C:/um/click.wav', durationSeconds: 10 } },
      { id: 'b', name: 'B', click: { path: 'C:/dois/click.wav', durationSeconds: 10 } },
    );
    const copies = planAudioCopies(plan);
    expect(copies.size).toBe(2);
    const names = [...copies.values()].map((copy) => copy.fileName.toLowerCase());
    expect(new Set(names).size).toBe(2);
  });

  it('o mesmo arquivo usado em duas músicas é copiado uma só vez', () => {
    const shared = { path: 'C:/click/120.mp3', durationSeconds: 10 };
    const plan = planOf({ id: 'a', name: 'A', click: shared }, { id: 'b', name: 'B', click: shared });
    const copies = planAudioCopies(plan);
    expect(copies.size).toBe(1);
    expect([...copies.values()][0]?.fileName).toBe('01 - A - Click.mp3');
  });

  it('o mesmo arquivo usado como VS de uma música e como click de outra gera duas cópias, cada uma com o seu rótulo', () => {
    const shared = 'C:/audio/pad.wav';
    const plan = planOf(
      { id: 'a', name: 'A', vs: { path: shared, durationSeconds: 10 } },
      { id: 'b', name: 'B', click: { path: shared, durationSeconds: 10 } },
    );
    const names = [...planAudioCopies(plan).values()].map((copy) => copy.fileName);
    expect(names).toEqual(['01 - A - VS.wav', '02 - B - Click.wav']);
  });

  it.skipIf(process.platform !== 'win32')('o mesmo arquivo escrito de dois jeitos no Windows é copiado uma só vez', () => {
    const plan = planOf(
      { id: 'a', name: 'A', click: { path: 'C:\\Click\\120.mp3', durationSeconds: 10 } },
      { id: 'b', name: 'B', click: { path: 'c:/click/120.MP3', durationSeconds: 10 } },
    );
    expect(planAudioCopies(plan).size).toBe(1);
  });

  it('músicas que viram o mesmo nome saneado não colidem', () => {
    const plan = planOf(
      { id: 'a', name: 'Santo?', vs: { path: 'C:/1/a.wav', durationSeconds: 10 } },
      { id: 'b', name: 'Santo*', vs: { path: 'C:/2/b.wav', durationSeconds: 10 } },
    );
    const names = [...planAudioCopies(plan).values()].map((copy) => copy.fileName);
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(2);
  });

  it('o número ganha zeros à esquerda para ordenar bem (pelo menos dois dígitos)', () => {
    const songs = Array.from({ length: 12 }, (_, i) => ({
      id: `s${i}`,
      name: `M${i}`,
      vs: { path: `C:/vs/${i}.wav`, durationSeconds: 1 },
    }));
    const names = [...planAudioCopies(planOf(...songs)).values()].map((c) => c.fileName);
    expect(names[0]).toBe('01 - M0 - VS.wav');
    expect(names[11]).toBe('12 - M11 - VS.wav');
  });
});

describe('Cópia dos áudios', () => {
  it('copia bit a bit (mesmo hash) e informa tamanho e data', async () => {
    const source = temp.write('origem/VS.wav', Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 31) % 256)));
    const destination = join(temp.path, 'saida-1');
    mkdirSync(destination);
    const result = await copyAudioFiles([{ role: 'vs', sourcePath: source, fileName: '01 - A - VS.wav' }], destination);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const copied = result.value.get(copyKey('vs', source));
    expect(copied?.sizeBytes).toBe(5000);
    expect(sha256(copied?.copiedPath ?? '')).toBe(sha256(source));
    expect(copied?.modifiedSeconds).toBeGreaterThan(1_600_000_000);
  });

  it('nunca sobrescreve um arquivo que já exista no destino', async () => {
    const source = temp.write('origem/novo.wav', 'novo');
    const destination = join(temp.path, 'saida-2');
    mkdirSync(destination);
    writeFileSync(join(destination, 'x.wav'), 'antigo');
    const result = await copyAudioFiles([{ role: 'vs', sourcePath: source, fileName: 'x.wav' }], destination);
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('AUDIO_COPY_FAILED');
    expect(readFileSync(join(destination, 'x.wav'), 'utf8')).toBe('antigo');
  });

  it('informa todos os arquivos que não puderam ser copiados', async () => {
    const destination = join(temp.path, 'saida-3');
    mkdirSync(destination);
    const result = await copyAudioFiles(
      [
        { role: 'vs', sourcePath: join(temp.path, 'nao-existe-1.wav'), fileName: 'a.wav' },
        { role: 'click', sourcePath: join(temp.path, 'nao-existe-2.wav'), fileName: 'b.wav' },
      ],
      destination,
    );
    expect(result.diagnostics.map((d) => d.code)).toEqual(['AUDIO_COPY_FAILED', 'AUDIO_COPY_FAILED']);
    expect(existsSync(join(destination, 'a.wav'))).toBe(false);
  });
});
