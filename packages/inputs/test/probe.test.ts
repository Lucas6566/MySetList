import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMusicMetadataProbe, interpretFormat } from '../src/index.js';
import { makeWav, useTempDir } from './helpers.js';

const probe = createMusicMetadataProbe();
const temp = useTempDir();

function codesOf(result: { diagnostics: { code: string }[] }): string[] {
  return result.diagnostics.map((d) => d.code);
}

/** PNG mínimo (assinatura + chunk IHDR de 1x1), o bastante para ser reconhecido como imagem. */
function pngBytes(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const length = Buffer.alloc(4);
  length.writeUInt32BE(ihdr.length, 0);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    length,
    Buffer.from('IHDR'),
    ihdr,
    Buffer.alloc(4),
    Buffer.alloc(64),
  ]);
}

describe('Ler duração, taxa de amostragem e canais', () => {
  it('WAV estéreo de 44100 Hz com 10 s', async () => {
    const result = await probe.probe(temp.write('estereo.wav', makeWav({ channels: 2, sampleRate: 44100, seconds: 10 })));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.channels).toBe(2);
    expect(result.value.sampleRate).toBe(44100);
    expect(Math.abs(result.value.durationSeconds - 10)).toBeLessThanOrEqual(1 / 44100);
    expect(result.value.container).toBe('WAVE');
  });

  it('WAV mono de 48000 Hz', async () => {
    const result = await probe.probe(temp.write('mono.wav', makeWav({ channels: 1, sampleRate: 48000, seconds: 2.5 })));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.channels).toBe(1);
      expect(result.value.sampleRate).toBe(48000);
      expect(Math.abs(result.value.durationSeconds - 2.5)).toBeLessThanOrEqual(1 / 48000);
    }
  });

  it('não modifica o arquivo lido', async () => {
    const file = temp.write('intacto.wav', makeWav({ seconds: 1 }));
    const before = statSync(file);
    await probe.probe(file);
    const after = statSync(file);
    expect(after.size).toBe(before.size);
    expect(after.mtimeMs).toBe(before.mtimeMs);
  });
});

describe('Recusar formato não suportado', () => {
  it('arquivo de texto com extensão .wav', async () => {
    const result = await probe.probe(temp.write('texto.wav', 'isto não é um áudio, é só texto\n'.repeat(10)));
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toEqual(['UNSUPPORTED_FORMAT']);
    expect(result.diagnostics[0]?.message).toContain('Formatos aceitos');
  });

  // A biblioteca lança (em vez de devolver campos vazios) para tipos que reconhece como não-áudio
  // ou que não consegue identificar; isso continua sendo "formato não suportado", não "corrompido".
  it.each([
    ['PNG', pngBytes()],
    ['PDF', Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n'.repeat(20))],
    ['ZIP', Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(200, 1)])],
  ])('arquivo %s com extensão .wav', async (label, content) => {
    const result = await probe.probe(temp.write(`falso-${label}.wav`, content));
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toEqual(['UNSUPPORTED_FORMAT']);
    expect(result.diagnostics[0]?.message).toContain('Formatos aceitos');
  });

  it('formato reconhecido mas fora da lista (ex.: contêiner ASF do .wma) lista os suportados', () => {
    const result = interpretFormat('musica.wma', { container: 'ASF', duration: 100, sampleRate: 44100, numberOfChannels: 2 });
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toEqual(['UNSUPPORTED_FORMAT']);
    expect(result.diagnostics[0]?.message).toContain('ASF');
    expect(result.diagnostics[0]?.message).toContain('WAV, AIFF, FLAC, Ogg Vorbis e MP3');
  });

  it('MPEG que não é Layer 3 não é aceito', () => {
    const result = interpretFormat('a.mp2', { container: 'MPEG', codec: 'MPEG 1 Layer 2', duration: 10, sampleRate: 44100, numberOfChannels: 2 });
    expect(codesOf(result)).toEqual(['UNSUPPORTED_FORMAT']);
  });

  it.each([
    ['FLAC', undefined],
    ['AIFF', undefined],
    ['Ogg/Vorbis I', 'Vorbis I'],
    ['MPEG', 'MPEG 1 Layer 3'],
  ])('aceita o contêiner %s', (container, codec) => {
    const result = interpretFormat('a', { container, codec, duration: 10, sampleRate: 44100, numberOfChannels: 2 });
    expect(result.ok).toBe(true);
  });
});

describe('Recusar áudio com mais de dois canais', () => {
  it('WAV de seis canais informa quantos canais tem', async () => {
    const result = await probe.probe(temp.write('seis.wav', makeWav({ channels: 6, seconds: 1 })));
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toEqual(['TOO_MANY_CHANNELS']);
    expect(result.diagnostics[0]?.message).toContain('6 canais');
    expect(result.diagnostics[0]?.message).toContain('mono e estéreo');
  });
});

describe('Recusar arquivo vazio, corrompido ou sem duração', () => {
  it('arquivo de 0 bytes', async () => {
    const result = await probe.probe(temp.write('vazio.wav', Buffer.alloc(0)));
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toEqual(['EMPTY_FILE']);
    expect(result.diagnostics[0]?.message).toContain('vazio');
  });

  it('WAV com cabeçalho truncado', async () => {
    const result = await probe.probe(temp.write('truncado.wav', makeWav().subarray(0, 20)));
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toEqual(['CORRUPT_AUDIO']);
    expect(result.diagnostics[0]?.message).toContain('corrompido ou incompleto');
  });

  it('arquivo inexistente', async () => {
    const result = await probe.probe(join(temp.path, 'nao-existe.wav'));
    expect(codesOf(result)).toEqual(['FILE_NOT_FOUND']);
  });

  it('caminho que o sistema não consegue acessar não é "arquivo não encontrado"', async () => {
    const result = await probe.probe(join(temp.path, 'com\0nulo.wav'));
    expect(codesOf(result)).toEqual(['FILE_NOT_READABLE']);
  });

  it('todo diagnóstico traz o caminho do arquivo', async () => {
    const file = temp.write('vazio2.wav', Buffer.alloc(0));
    const result = await probe.probe(file);
    expect(result.diagnostics[0]?.subject?.path).toBe(file);
  });
});

// Integração com um MP3 real da biblioteca de clicks do projeto.
const realClick = join(import.meta.dirname, '..', '..', '..', 'data', 'click', '120.mp3');

describe.skipIf(!existsSync(realClick))('MP3 real de data/click', () => {
  it('lê a duração de um click longo sem alterar o arquivo', async () => {
    const before = statSync(realClick);
    const result = await probe.probe(realClick);
    const after = statSync(realClick);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.container).toBe('MPEG');
      expect(result.value.channels).toBeGreaterThanOrEqual(1);
      // 120 BPM em 384 compassos de 4/4: 384 × 2 s = 768 s.
      expect(Math.abs(result.value.durationSeconds - 768)).toBeLessThan(1);
    }
    expect(after.size).toBe(before.size);
    expect(after.mtimeMs).toBe(before.mtimeMs);
  });

  it('calcula a duração pelo conteúdo quando o cabeçalho Xing não existe', async () => {
    const original = readFileSync(realClick);
    const info = original.indexOf('Info');
    const tag = info >= 0 ? info : original.indexOf('Xing');
    expect(tag, 'o MP3 de teste deveria ter um quadro de cabeçalho Info/Xing').toBeGreaterThan(0);

    // Remove tudo até o fim do quadro Info/Xing (o quadro começa 36 bytes antes da etiqueta,
    // em estéreo, e tem 417 ou 418 bytes a 128 kbps e 44,1 kHz), deixando só quadros de áudio.
    const frameStart = tag - 36;
    const frameLength = (original[frameStart + 2]! & 0x02) !== 0 ? 418 : 417;
    const withoutHeader = temp.write('sem-cabecalho.mp3', original.subarray(frameStart + frameLength));

    const result = await probe.probe(withoutHeader);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(Math.abs(result.value.durationSeconds - 768)).toBeLessThan(1);
    }
  });
});
