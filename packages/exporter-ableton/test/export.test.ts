import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { createAbletonExporter, type AbletonExportOptions } from '../src/index.js';
import { arrangementEvents } from '../src/base-project.js';
import { canonicalXml, childElements, descend, parseXml, valueOf, type Document, type Element } from '../src/xml.js';
import { alsBytes, baseXml, fakeProbe, planOf, useTempDir, type BaseOptions } from './helpers.js';

const temp = useTempDir();
const live8Example = join(import.meta.dirname, '..', '..', '..', 'data', 'ExemploAls', 'MultiTrack.als');
const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

let counter = 0;
/** Cenário isolado: arquivos de origem, projeto-base e pasta de saída próprios. */
function scenario(base: BaseOptions = {}) {
  const dir = `cenario-${++counter}`;
  const files = {
    aleluia: temp.write(`${dir}/vs/Aleluia (VS).wav`, Buffer.from(Array.from({ length: 3000 }, (_, i) => (i * 7) % 256))),
    click: temp.write(`${dir}/click/120.mp3`, Buffer.from(Array.from({ length: 4000 }, (_, i) => (i * 13) % 256))),
    santo: temp.write(`${dir}/vs/Santo (VS).wav`, Buffer.from(Array.from({ length: 2000 }, (_, i) => (i * 3) % 256))),
  };
  const baseXmlText = baseXml(base);
  const options: AbletonExportOptions = {
    baseProjectPath: temp.write(`${dir}/base.als`, alsBytes(baseXmlText)),
    outputDir: join(temp.path, dir, 'saida'),
    projectName: 'Culto de Domingo',
  };
  const probe = fakeProbe({
    'Aleluia (VS).wav': { durationSeconds: 200, sampleRate: 44100 },
    '120.mp3': { durationSeconds: 768.026, sampleRate: 44100 },
    'Santo (VS).wav': { durationSeconds: 180, sampleRate: 48000 },
  });
  const plan = planOf(
    { id: 'a', name: 'Aleluia', vs: { path: files.aleluia, durationSeconds: 200 } },
    { id: 'b', name: 'Pad em Ré', click: { path: files.click, durationSeconds: 768.026 } },
    { id: 'c', name: 'Santo', vs: { path: files.santo, durationSeconds: 180 } },
  );
  return { dir, files, options, probe, plan, baseXmlText, exporter: createAbletonExporter({ probe }) };
}

function readAls(path: string): Document {
  return parseXml(gunzipSync(readFileSync(path)).toString('utf8'));
}

function audioTrack(document: Document, name: string): Element {
  const tracks = document.getElementsByTagName('AudioTrack');
  for (let i = 0; i < tracks.length; i++) {
    const track = tracks.item(i) as Element;
    if (descend(track, 'Name', 'UserName')?.getAttribute('Value') === name) return track;
  }
  throw new Error(`track ${name} não encontrada`);
}

function clipsOf(document: Document, trackName: string): Element[] {
  return childElements(arrangementEvents(audioTrack(document, trackName)) as Element, 'AudioClip');
}

const value = (element: Element, ...path: string[]) => {
  const parent = descend(element, ...path.slice(0, -1));
  return parent === undefined ? undefined : valueOf(parent, path.at(-1) as string);
};

describe('Gerar a pasta do projeto a partir do projeto-base', () => {
  it('cria a pasta com o .als e os áudios, e o .als descomprimido é um XML bem formado', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, s.options);
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    if (!result.ok) return;

    expect(result.value.projectDir).toBe(join(s.options.outputDir, 'Culto de Domingo Project'));
    expect(result.value.alsPath).toBe(join(result.value.projectDir, 'Culto de Domingo.als'));
    expect(readdirSync(result.value.projectDir).sort()).toEqual(['Culto de Domingo.als', 'Samples']);
    expect(readdirSync(join(result.value.projectDir, 'Samples', 'Imported')).sort()).toEqual([
      '01 - Aleluia - VS.wav',
      '02 - Pad em Ré - Click.mp3',
      '03 - Santo - VS.wav',
    ]);
    expect(() => readAls(result.value.alsPath)).not.toThrow();
    expect(result.value.clipCount).toBe(3);
  });

  it('o arquivo gravado é gzip com XML em UTF-8 e declaração', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, s.options);
    if (!result.ok) throw new Error('falhou');
    const bytes = readFileSync(result.value.alsPath);
    expect([bytes[0], bytes[1]]).toEqual([0x1f, 0x8b]);
    const text = gunzipSync(bytes).toString('utf8');
    expect(text.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(text).toContain('A-Reverb &amp; Delay çã');
  });
});

describe('Posicionar clips em sequência, sem warp', () => {
  it('música com VS só na track de VS; música só com click só na track de Click', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, s.options);
    if (!result.ok) throw new Error('falhou');
    const document = readAls(result.value.alsPath);

    expect(clipsOf(document, 'VS').map((c) => value(c, 'Name'))).toEqual(['Aleluia', 'Santo']);
    expect(clipsOf(document, 'Click').map((c) => value(c, 'Name'))).toEqual(['Pad em Ré']);
  });

  it('os clips ficam em sequência, em beats a 120 BPM, e sem warp', async () => {
    const s = scenario({ tempo: 120 });
    const result = await s.exporter.export(s.plan, s.options);
    if (!result.ok) throw new Error('falhou');
    const document = readAls(result.value.alsPath);

    const [aleluia, santo] = clipsOf(document, 'VS') as [Element, Element];
    const [pad] = clipsOf(document, 'Click') as [Element];
    // Aleluia 0–200 s, pad 200–968,026 s, Santo 968,026–1148,026 s; 2 beats por segundo.
    expect([value(aleluia, 'CurrentStart'), value(aleluia, 'CurrentEnd')]).toEqual(['0', '400']);
    expect([value(pad, 'CurrentStart'), Number(value(pad, 'CurrentEnd'))]).toEqual(['400', 400 + 768.026 * 2]);
    expect(Number(value(santo, 'CurrentStart'))).toBeCloseTo((200 + 768.026) * 2, 9);
    expect(Number(value(santo, 'CurrentEnd')) - Number(value(santo, 'CurrentStart'))).toBeCloseTo(360, 9);
    for (const clip of [aleluia, pad, santo]) expect(value(clip, 'IsWarped')).toBe('false');
  });

  it('usa o tempo do projeto-base na conversão', async () => {
    const s = scenario({ tempo: 90 });
    const result = await s.exporter.export(s.plan, s.options);
    if (!result.ok) throw new Error('falhou');
    const [aleluia] = clipsOf(readAls(result.value.alsPath), 'VS') as [Element];
    expect(Number(value(aleluia, 'CurrentEnd'))).toBe(300);
  });

  it('cada clip recebe um identificador único, acima dos já existentes no projeto', async () => {
    const s = scenario({ tracks: [{ name: 'VS' }, { name: 'Click' }, { name: 'Bateria', clips: '<AudioClip Id="5" Time="0" />' }] });
    const result = await s.exporter.export(s.plan, s.options);
    if (!result.ok) throw new Error('falhou');
    const document = readAls(result.value.alsPath);
    const ids = [...clipsOf(document, 'VS'), ...clipsOf(document, 'Click')].map((c) => Number(c.getAttribute('Id')));
    expect(new Set(ids).size).toBe(3);
    expect(Math.min(...ids)).toBeGreaterThan(5);
  });

  it('usa a duração e a taxa lidas da sonda, uma leitura por arquivo', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, s.options);
    if (!result.ok) throw new Error('falhou');
    const [, santo] = clipsOf(readAls(result.value.alsPath), 'VS') as [Element, Element];
    expect(value(santo, 'SampleRef', 'DefaultSampleRate')).toBe('48000');
    expect(value(santo, 'SampleRef', 'DefaultDuration')).toBe(String(180 * 48000));
    expect(s.probe.calls).toHaveLength(3);
  });
});

describe('Copiar os áudios para dentro do projeto', () => {
  it('o arquivo copiado tem exatamente o mesmo conteúdo do original', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, s.options);
    if (!result.ok) throw new Error('falhou');
    for (const audio of result.value.audio) expect(sha256(audio.copiedPath)).toBe(sha256(audio.sourcePath));
  });

  it('referencia cada áudio por caminho relativo ao projeto e não depende da pasta de origem', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, s.options);
    if (!result.ok) throw new Error('falhou');
    const text = gunzipSync(readFileSync(result.value.alsPath)).toString('utf8');

    const [aleluia] = clipsOf(readAls(result.value.alsPath), 'VS') as [Element];
    expect(value(aleluia, 'SampleRef', 'FileRef', 'RelativePath')).toBe('Samples/Imported/01 - Aleluia - VS.wav');
    expect(value(aleluia, 'SampleRef', 'FileRef', 'Path')).toContain('Culto de Domingo Project/Samples/Imported/01 - Aleluia - VS.wav');
    expect(text).not.toContain(join(temp.path, s.dir, 'vs').replaceAll('\\', '/'));
    expect(text).not.toContain(join(temp.path, s.dir, 'click').replaceAll('\\', '/'));
    expect(text).not.toContain('Aleluia (VS).wav');
  });

  it('o mesmo arquivo usado como click de duas músicas é copiado uma só vez', async () => {
    const s = scenario();
    const plan = planOf(
      { id: 'a', name: 'Pad 1', click: { path: s.files.click, durationSeconds: 768.026 } },
      { id: 'b', name: 'Pad 2', click: { path: s.files.click, durationSeconds: 768.026 } },
    );
    const result = await s.exporter.export(plan, s.options);
    if (!result.ok) throw new Error(`falhou: ${JSON.stringify(result.diagnostics)}`);
    expect(result.value.audio).toHaveLength(1);
    expect(readdirSync(join(result.value.projectDir, 'Samples', 'Imported'))).toHaveLength(1);
    const clips = clipsOf(readAls(result.value.alsPath), 'Click');
    expect(clips.map((c) => value(c, 'SampleRef', 'FileRef', 'RelativePath'))).toEqual([
      'Samples/Imported/01 - Pad 1 - Click.mp3',
      'Samples/Imported/01 - Pad 1 - Click.mp3',
    ]);
  });

  it('música com caracteres inválidos no nome gera arquivos válidos no Windows e .als bem formado', async () => {
    const s = scenario();
    const plan = planOf({ id: 'a', name: 'Santo: Eis o "Cordeiro" / Ao Vivo', vs: { path: s.files.santo, durationSeconds: 180 } });
    const result = await s.exporter.export(plan, { ...s.options, projectName: 'Culto: "Noite" <1>' });
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    if (!result.ok) return;
    const names = readdirSync(join(result.value.projectDir, 'Samples', 'Imported'));
    for (const name of [...names, ...readdirSync(result.value.projectDir)]) expect(name).not.toMatch(/[<>:"/\\|?*]/);
    const [clip] = clipsOf(readAls(result.value.alsPath), 'VS') as [Element];
    expect(value(clip, 'Name')).toBe('Santo: Eis o "Cordeiro" / Ao Vivo');
  });
});

describe('Preservar o projeto-base', () => {
  it('tirando os clips incluídos, o projeto gerado é equivalente ao base', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, s.options);
    if (!result.ok) throw new Error('falhou');
    const generated = readAls(result.value.alsPath);
    for (const name of ['VS', 'Click']) {
      const events = arrangementEvents(audioTrack(generated, name)) as Element;
      for (const clip of childElements(events)) events.removeChild(clip);
    }
    expect(canonicalXml(generated)).toBe(canonicalXml(parseXml(s.baseXmlText)));
  });

  it('o cabeçalho (versão, criador, revisão) do base é mantido', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, s.options);
    if (!result.ok) throw new Error('falhou');
    const root = readAls(result.value.alsPath).documentElement as Element;
    expect(root.getAttribute('Creator')).toBe('Ableton Live 12.1d1');
    expect(root.getAttribute('MinorVersion')).toBe('12.0_12117');
    expect(root.getAttribute('Revision')).toBe('abc123');
  });

  it('o arquivo do projeto-base não é alterado', async () => {
    const s = scenario();
    const before = sha256(s.options.baseProjectPath);
    await s.exporter.export(s.plan, s.options);
    expect(sha256(s.options.baseProjectPath)).toBe(before);
  });

  it('o ganho e a saída do plano são ignorados: roteamento e mixer do base ficam como estão', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, s.options);
    if (!result.ok) throw new Error('falhou');
    const text = gunzipSync(readFileSync(result.value.alsPath)).toString('utf8');
    expect(text).not.toContain('AudioOutputRouting');
  });
});

describe('Destino nunca é sobrescrito', () => {
  it('destino que já contém um projeto falha, informa o conflito e não altera nada', async () => {
    const s = scenario();
    const first = await s.exporter.export(s.plan, s.options);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const alsBefore = sha256(first.value.alsPath);
    const listing = (dir: string): string[] => readdirSync(dir, { recursive: true }).map(String).sort();
    const before = listing(first.value.projectDir);

    const second = await s.exporter.export(s.plan, s.options);
    expect(second.ok).toBe(false);
    expect(second.diagnostics.map((d) => d.code)).toEqual(['DESTINATION_EXISTS']);
    expect(second.diagnostics[0]?.message).toContain('Nada foi alterado');
    expect(sha256(first.value.alsPath)).toBe(alsBefore);
    expect(listing(first.value.projectDir)).toEqual(before);
  });

  it('pasta de destino vazia já existente é aceita', async () => {
    const s = scenario();
    mkdirSync(join(s.options.outputDir, 'Culto de Domingo Project'), { recursive: true });
    const result = await s.exporter.export(s.plan, s.options);
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  });

  it('um arquivo com o nome da pasta de destino também é recusado', async () => {
    const s = scenario();
    mkdirSync(s.options.outputDir, { recursive: true });
    writeFileSync(join(s.options.outputDir, 'Culto de Domingo Project'), 'sou um arquivo');
    const result = await s.exporter.export(s.plan, s.options);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['DESTINATION_EXISTS']);
  });
});

describe('Falhas não deixam nada pela metade', () => {
  it('track ausente falha sem criar pasta alguma', async () => {
    const s = scenario({ tracks: [{ name: 'VS' }, { name: 'Bateria' }] });
    const result = await s.exporter.export(s.plan, s.options);
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['TRACK_NOT_FOUND']);
    expect(result.diagnostics[0]?.message).toContain('"Bateria"');
    expect(existsSync(s.options.outputDir)).toBe(false);
  });

  it('track que já tem clips falha com orientação', async () => {
    const s = scenario({ tracks: [{ name: 'VS', clips: '<AudioClip Id="1" Time="0" />' }, { name: 'Click' }] });
    const result = await s.exporter.export(s.plan, s.options);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['TRACK_NOT_EMPTY']);
    expect(existsSync(s.options.outputDir)).toBe(false);
  });

  it('tempo automatizado falha informando que só tempo fixo é suportado', async () => {
    const s = scenario({ tempoAutomation: [{ time: 32, value: 100 }] });
    const result = await s.exporter.export(s.plan, s.options);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['BASE_TEMPO_AUTOMATED']);
    expect(existsSync(s.options.outputDir)).toBe(false);
  });

  it('projeto-base do Live 8 (o MultiTrack.als do usuário) é recusado com orientação', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, { ...s.options, baseProjectPath: live8Example });
    expect(result.diagnostics.map((d) => d.code)).toEqual(['BASE_UNSUPPORTED_VERSION']);
    expect(result.diagnostics[0]?.message).toContain('8.4.2');
    expect(existsSync(s.options.outputDir)).toBe(false);
  });

  it('projeto-base inexistente ou que não é .als falha com mensagem clara', async () => {
    const s = scenario();
    const missing = await s.exporter.export(s.plan, { ...s.options, baseProjectPath: join(temp.path, 'nao-existe.als') });
    expect(missing.diagnostics.map((d) => d.code)).toEqual(['BASE_NOT_FOUND']);

    const notAls = temp.write(`${s.dir}/texto.als`, 'não sou um .als');
    const invalid = await s.exporter.export(s.plan, { ...s.options, baseProjectPath: notAls });
    expect(invalid.diagnostics.map((d) => d.code)).toEqual(['BASE_NOT_ALS']);
  });

  it('reúne de uma vez os problemas do base, do destino e dos áudios', async () => {
    const s = scenario({ tracks: [{ name: 'VS' }] });
    const failing = createAbletonExporter({
      probe: fakeProbe({
        'Aleluia (VS).wav': { code: 'CORRUPT_AUDIO', message: 'O áudio está corrompido' },
        '120.mp3': { durationSeconds: 768.026, sampleRate: 44100 },
        'Santo (VS).wav': { code: 'TOO_MANY_CHANNELS', message: 'O áudio tem 6 canais' },
      }),
    });
    const result = await failing.export(s.plan, s.options);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['TRACK_NOT_FOUND', 'CORRUPT_AUDIO', 'TOO_MANY_CHANNELS']);
    expect(existsSync(s.options.outputDir)).toBe(false);
  });

  it('falha na cópia desfaz o que foi criado e deixa o destino como estava', async () => {
    const s = scenario();
    rmSync(s.files.santo);
    const result = await s.exporter.export(s.plan, s.options);
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['AUDIO_COPY_FAILED']);
    expect(existsSync(join(s.options.outputDir, 'Culto de Domingo Project'))).toBe(false);
  });

  it('falha na cópia não apaga uma pasta de destino vazia que já existia, só o que foi criado nela', async () => {
    const s = scenario();
    const projectDir = join(s.options.outputDir, 'Culto de Domingo Project');
    mkdirSync(projectDir, { recursive: true });
    rmSync(s.files.click);
    const result = await s.exporter.export(s.plan, s.options);
    expect(result.ok).toBe(false);
    expect(existsSync(projectDir)).toBe(true);
    expect(readdirSync(projectDir)).toEqual([]);
  });

  it('sonda que lança exceção vira erro, não derruba a exportação', async () => {
    const s = scenario();
    const exploding = createAbletonExporter({
      probe: {
        async probe() {
          throw new Error('falha interna');
        },
      },
    });
    const result = await exploding.export(s.plan, s.options);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['PROBE_FAILED', 'PROBE_FAILED', 'PROBE_FAILED']);
  });
});

describe('Conferir antes de exportar (check)', () => {
  it('base e destino válidos: sem erros e sem escrever nada', async () => {
    const s = scenario();
    const result = await s.exporter.check(s.options);
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    expect(existsSync(s.options.outputDir)).toBe(false);
    expect(s.probe.calls).toEqual([]);
  });

  it('reúne os problemas do base, das tracks e do destino sem precisar de plano', async () => {
    const s = scenario({ tracks: [{ name: 'Outra' }] });
    mkdirSync(join(s.options.outputDir, 'Culto de Domingo Project'), { recursive: true });
    writeFileSync(join(s.options.outputDir, 'Culto de Domingo Project', 'x.txt'), 'ocupado');
    const result = await s.exporter.check(s.options);
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['TRACK_NOT_FOUND', 'TRACK_NOT_FOUND', 'DESTINATION_EXISTS']);
  });

  it('projeto-base do Live 8 é recusado já na conferência', async () => {
    const s = scenario();
    const result = await s.exporter.check({ ...s.options, baseProjectPath: live8Example });
    expect(result.diagnostics.map((d) => d.code)).toEqual(['BASE_UNSUPPORTED_VERSION']);
  });
});

describe('Progresso da cópia', () => {
  it('informa cada arquivo copiado, com posição e total', async () => {
    const s = scenario();
    const events: { file: string; index: number; total: number }[] = [];
    const result = await s.exporter.export(s.plan, s.options, (event) => events.push(event));
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    expect(events).toEqual([
      { kind: 'copying', file: '01 - Aleluia - VS.wav', index: 1, total: 3 },
      { kind: 'copying', file: '03 - Santo - VS.wav', index: 2, total: 3 },
      { kind: 'copying', file: '02 - Pad em Ré - Click.mp3', index: 3, total: 3 },
    ]);
  });

  it('não emite progresso quando a exportação falha antes de copiar', async () => {
    const s = scenario({ tracks: [{ name: 'Outra' }] });
    const events: unknown[] = [];
    await s.exporter.export(s.plan, s.options, (event) => events.push(event));
    expect(events).toEqual([]);
  });
});

describe('Configurações do plano que o exportador ainda não escreve', () => {
  it('ganho e saída do plano geram avisos em vez de serem ignorados em silêncio', async () => {
    const s = scenario();
    const withSettings = {
      ...s.plan,
      tracks: [
        { ...s.plan.tracks[0], output: { kind: 'stereoPair', pair: 2 }, clips: s.plan.tracks[0].clips.map((c, i) => (i === 0 ? { ...c, gainDb: -6 } : c)) },
        s.plan.tracks[1],
      ],
    } as typeof s.plan;
    const result = await s.exporter.export(withSettings, s.options);
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    const warnings = result.diagnostics.filter((d) => d.severity === 'warning');
    expect(warnings.map((d) => d.code).sort()).toEqual(['GAIN_IGNORED', 'OUTPUT_ROUTE_IGNORED']);
    expect(warnings.find((d) => d.code === 'GAIN_IGNORED')?.message).toContain('"Aleluia"');
  });

  it('sem ganho nem saída no plano, não há avisos', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, s.options);
    expect(result.diagnostics).toEqual([]);
  });
});

describe('Opções inválidas', () => {
  it('nome do projeto em branco', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, { ...s.options, projectName: '   ' });
    expect(result.diagnostics.map((d) => d.code)).toContain('PROJECT_NAME_REQUIRED');
  });

  it('nomes iguais para as duas tracks', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, { ...s.options, trackNames: { vs: 'Track', click: 'track' } });
    expect(result.diagnostics.map((d) => d.code)).toContain('TRACK_NAMES_CONFLICT');
  });

  it('um nome de track `undefined` usa o padrão em vez de quebrar', async () => {
    const s = scenario();
    const result = await s.exporter.export(s.plan, { ...s.options, trackNames: { vs: undefined, click: undefined } as never });
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  });

  it('nomes de track configurados são usados', async () => {
    const s = scenario({ tracks: [{ name: 'Backing' }, { name: 'Metrônomo' }] });
    const result = await s.exporter.export(s.plan, { ...s.options, trackNames: { vs: 'Backing', click: 'Metrônomo' } });
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  });
});
