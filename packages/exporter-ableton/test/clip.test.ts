import { describe, expect, it } from 'vitest';
import { buildAudioClip, highestClipId, secondsToBeats, xmlSafe, type ClipSpec } from '../src/clip.js';
import { serializeXml } from '../src/xml.js';
import { childElements, descend, parseXml, valueOf, type Element } from '../src/xml.js';
import { baseXml } from './helpers.js';

const sample: ClipSpec['sample'] = {
  relativePath: 'Samples/Imported/01 - Aleluia - VS.wav',
  absolutePath: 'C:/Projetos/Aleluia Project/Samples/Imported/01 - Aleluia - VS.wav',
  fileSizeBytes: 123456,
  lastModifiedSeconds: 1700000000,
  durationSamples: 8820000,
  sampleRate: 44100,
};

function clip(overrides: Partial<ClipSpec> = {}): Element {
  const document = parseXml(baseXml());
  return buildAudioClip(document, {
    id: 7,
    name: 'Aleluia',
    startBeats: 0,
    durationSeconds: 200,
    tempoBpm: 120,
    sample,
    ...overrides,
  });
}

const value = (element: Element, ...path: string[]) => {
  const parent = descend(element, ...path.slice(0, -1));
  return parent === undefined ? undefined : valueOf(parent, path.at(-1) as string);
};

describe('Conversão de segundos em beats', () => {
  it('a 120 BPM um segundo são dois beats', () => {
    expect(secondsToBeats(1, 120)).toBe(2);
  });

  it('a segunda música, que começa em 200 s, começa no beat 400', () => {
    expect(secondsToBeats(200, 120)).toBe(400);
  });

  it('um áudio de 180 s ocupa 360 beats', () => {
    expect(secondsToBeats(180, 120)).toBe(360);
  });

  it('respeita tempos que não são inteiros', () => {
    expect(secondsToBeats(60, 97.5)).toBeCloseTo(97.5, 10);
  });
});

describe('Montar o clip sem warp', () => {
  it('posiciona o início em beats e ocupa o comprimento exato do áudio', () => {
    const element = clip({ startBeats: 400, durationSeconds: 180 });
    expect(element.getAttribute('Time')).toBe('400');
    expect(value(element, 'CurrentStart')).toBe('400');
    expect(value(element, 'CurrentEnd')).toBe('760');
  });

  it('não tem warp e não repete (loop desligado)', () => {
    const element = clip();
    expect(value(element, 'IsWarped')).toBe('false');
    expect(value(element, 'WarpMode')).toBe('0');
    expect(value(element, 'Loop', 'LoopOn')).toBe('false');
  });

  it('marcadores de loop ficam em segundos do próprio áudio', () => {
    const element = clip({ durationSeconds: 768.026 });
    for (const marker of ['LoopEnd', 'OutMarker', 'HiddenLoopEnd']) {
      expect(value(element, 'Loop', marker), marker).toBe('768.026');
    }
    expect(value(element, 'Loop', 'LoopStart')).toBe('0');
    expect(value(element, 'Loop', 'HiddenLoopStart')).toBe('0');
  });

  it('grava duração em amostras, taxa, tamanho do arquivo e data de modificação', () => {
    const element = clip();
    expect(value(element, 'SampleRef', 'DefaultDuration')).toBe('8820000');
    expect(value(element, 'SampleRef', 'DefaultSampleRate')).toBe('44100');
    expect(value(element, 'SampleRef', 'LastModDate')).toBe('1700000000');
    expect(value(element, 'SampleRef', 'FileRef', 'OriginalFileSize')).toBe('123456');
  });

  it('referencia o áudio por caminho relativo ao projeto', () => {
    const element = clip();
    expect(value(element, 'SampleRef', 'FileRef', 'RelativePath')).toBe(sample.relativePath);
    expect(value(element, 'SampleRef', 'FileRef', 'Path')).toBe(sample.absolutePath);
    expect(value(element, 'SampleRef', 'FileRef', 'RelativePathType')).toBe('1');
  });

  it('o segundo marcador de warp fica a 1/32 de beat no tempo do projeto', () => {
    const markers = childElements(descend(clip({ tempoBpm: 120 }), 'WarpMarkers') as Element, 'WarpMarker');
    expect(markers.map((m) => [m.getAttribute('Id'), m.getAttribute('SecTime'), m.getAttribute('BeatTime')])).toEqual([
      ['0', '0', '0'],
      ['1', '0.015625', '0.03125'],
    ]);
  });

  it('o nome com acentos e aspas vira atributo escapado e continua legível', () => {
    const element = clip({ name: 'Santo & "Cordeiro" <Ao Vivo> çã' });
    expect(value(element, 'Name')).toBe('Santo & "Cordeiro" <Ao Vivo> çã');
  });

  it('remove caracteres de controle que o XML 1.0 não permite, e o .als continua bem formado', () => {
    expect(xmlSafe('Intro\u0007 final\u0000')).toBe('Intro final');
    const document = parseXml(baseXml());
    const element = buildAudioClip(document, { id: 1, name: 'Intro\u0007', startBeats: 0, durationSeconds: 1, tempoBpm: 120, sample });
    document.documentElement?.appendChild(element);
    expect(() => parseXml(serializeXml(document))).not.toThrow();
    expect(value(element, 'Name')).toBe('Intro');
  });

  it('números muito pequenos saem em notação decimal, sem expoente', () => {
    const element = clip({ startBeats: 1e-7, durationSeconds: 1 });
    expect(element.getAttribute('Time')).toBe('0.0000001');
    expect(value(element, 'CurrentStart')).toBe('0.0000001');
    expect(JSON.stringify(serializeXml(element.ownerDocument as never))).not.toMatch(/\de-\d/);
  });

  it('o id e o ganho padrão são os informados', () => {
    const element = clip({ id: 42 });
    expect(element.getAttribute('Id')).toBe('42');
    expect(value(element, 'SampleVolume')).toBe('1');
  });
});

describe('Identificadores de clip', () => {
  it('o maior id existente considera clips de áudio e MIDI de qualquer track', () => {
    const xml = baseXml({ tracks: [{ name: 'VS' }, { name: 'Click' }, { name: 'Bateria', clips: '<AudioClip Id="5" Time="0" /><MidiClip Id="9" Time="4" />' }] });
    expect(highestClipId(parseXml(xml))).toBe(9);
  });

  it('é zero quando não há clips', () => {
    expect(highestClipId(parseXml(baseXml()))).toBe(0);
  });
});
