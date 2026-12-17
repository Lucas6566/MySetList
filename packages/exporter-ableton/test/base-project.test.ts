import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { findAudioTracks, parseBaseProject, readBaseProject, DEFAULT_TRACK_NAMES } from '../src/index.js';
import { alsBytes, baseXml, useTempDir } from './helpers.js';

const temp = useTempDir();
const live8Example = join(import.meta.dirname, '..', '..', '..', 'data', 'ExemploAls', 'MultiTrack.als');

function parse(xml: string) {
  return parseBaseProject(alsBytes(xml), 'base.als');
}

function codes(result: { diagnostics: { code: string }[] }): string[] {
  return result.diagnostics.map((d) => d.code);
}

describe('Ler o projeto-base do Live 12', () => {
  it('aceita um base válido e lê a versão e o tempo fixo', () => {
    const result = parse(baseXml({ tempo: 128 }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.tempoBpm).toBe(128);
    expect(result.value.version).toEqual({ creator: 'Ableton Live 12.1d1', major: 12 });
  });

  it('lê o arquivo do disco', async () => {
    const file = temp.write('base.als', alsBytes(baseXml()));
    const result = await readBaseProject(file);
    expect(result.ok).toBe(true);
  });

  it('arquivo inexistente informa o caminho', async () => {
    const result = await readBaseProject(join(temp.path, 'nao-existe.als'));
    expect(codes(result)).toEqual(['BASE_NOT_FOUND']);
    expect(result.diagnostics[0]?.message).toContain('nao-existe.als');
  });

  it('pasta no lugar do arquivo é recusada', async () => {
    const result = await readBaseProject(temp.path);
    expect(codes(result)).toEqual(['BASE_NOT_A_FILE']);
  });
});

describe('Recusar arquivo que não é um projeto do Ableton', () => {
  it('arquivo de texto', () => {
    const result = parseBaseProject(Buffer.from('isto não é um .als'), 'texto.als');
    expect(codes(result)).toEqual(['BASE_NOT_ALS']);
    expect(result.diagnostics[0]?.message).toContain('não é um projeto Ableton válido');
  });

  it('gzip cujo conteúdo não é XML', () => {
    const result = parseBaseProject(gzipSync(Buffer.from('só texto')), 'x.als');
    expect(codes(result)).toEqual(['BASE_NOT_ALS']);
  });

  it('XML bem formado que não é do Ableton', () => {
    const result = parseBaseProject(alsBytes('<?xml version="1.0"?><outra><coisa /></outra>'), 'x.als');
    expect(codes(result)).toEqual(['BASE_NOT_ALS']);
  });

  it('raiz do Ableton sem LiveSet', () => {
    const result = parseBaseProject(alsBytes('<Ableton MajorVersion="5" MinorVersion="12.0" />'), 'x.als');
    expect(codes(result)).toEqual(['BASE_NOT_ALS']);
  });
});

describe('Exigir projeto-base salvo no Live 12', () => {
  it('recusa o MultiTrack.als do usuário, salvo no Live 8.4.2, com orientação', async () => {
    const result = await readBaseProject(live8Example);
    expect(result.ok).toBe(false);
    expect(codes(result)).toEqual(['BASE_UNSUPPORTED_VERSION']);
    const message = result.diagnostics[0]?.message ?? '';
    expect(message).toContain('Ableton Live 8.4.2');
    expect(message).toContain('Abra o projeto no Live 12 e salve-o de novo');
  });

  it('recusa também um projeto do Live 11', () => {
    const result = parse(baseXml({ minor: '11.3_433', creator: 'Ableton Live 11.3.20' }));
    expect(codes(result)).toEqual(['BASE_UNSUPPORTED_VERSION']);
    expect(result.diagnostics[0]?.message).toContain('Live 11.3.20');
  });

  it('lê a versão pelo Creator quando o MinorVersion não ajuda', () => {
    const result = parse(baseXml({ minor: 'desconhecido', creator: 'Ableton Live 12.0.5' }));
    expect(result.ok).toBe(true);
  });
});

describe('Tempo fixo', () => {
  it('recusa automação de tempo com mais de um evento', () => {
    const result = parse(baseXml({ tempo: 120, tempoAutomation: [{ time: 64, value: 140 }] }));
    expect(codes(result)).toEqual(['BASE_TEMPO_AUTOMATED']);
    expect(result.diagnostics[0]?.message).toContain('só tempo fixo é suportado');
  });

  it('recusa evento inicial de tempo diferente do tempo manual', () => {
    const xml = baseXml({ tempo: 120 }).replace('<FloatEvent Time="-63072000" Value="120" />', '<FloatEvent Time="-63072000" Value="90" />');
    expect(codes(parse(xml))).toEqual(['BASE_TEMPO_AUTOMATED']);
  });

  it('aceita o evento inicial que só repete o tempo fixo', () => {
    expect(parse(baseXml({ tempo: 95.5 })).ok).toBe(true);
  });

  it('recusa tempo cujo alvo de automação não pode ser lido, em vez de supor tempo fixo', () => {
    const xml = baseXml().replace('<AutomationTarget Id="8" />', '');
    expect(codes(parse(xml))).toEqual(['BASE_TEMPO_UNREADABLE']);
  });

  it('recusa projeto sem tempo legível', () => {
    const xml = baseXml().replace('<Manual Value="120" />', '<Manual Value="abc" />');
    expect(codes(parse(xml))).toEqual(['BASE_TEMPO_UNREADABLE']);
  });
});

describe('Localizar as tracks de VS e de Click', () => {
  function tracksOf(xml: string, names = DEFAULT_TRACK_NAMES) {
    const base = parse(xml);
    if (!base.ok) throw new Error(`base inválido: ${codes(base).join(', ')}`);
    return findAudioTracks(base.value, names);
  }

  it('encontra as tracks pelo nome padrão', () => {
    expect(tracksOf(baseXml()).ok).toBe(true);
  });

  it('o nome é comparado sem diferenciar maiúsculas nem espaços nas pontas', () => {
    expect(tracksOf(baseXml({ tracks: [{ name: 'vs' }, { name: 'CLICK' }] })).ok).toBe(true);
    expect(tracksOf(baseXml(), { vs: ' VS ', click: 'click' }).ok).toBe(true);
  });

  it('usa nomes configurados', () => {
    const xml = baseXml({ tracks: [{ name: 'Backing' }, { name: 'Metrônomo' }] });
    expect(tracksOf(xml, { vs: 'Backing', click: 'Metrônomo' }).ok).toBe(true);
  });

  it('track ausente informa o nome procurado e lista as tracks de áudio existentes', () => {
    const result = tracksOf(baseXml({ tracks: [{ name: 'VS' }, { name: 'Bateria' }] }));
    expect(result.ok).toBe(false);
    expect(codes(result)).toEqual(['TRACK_NOT_FOUND']);
    const message = result.diagnostics[0]?.message ?? '';
    expect(message).toContain('"Click"');
    expect(message).toContain('"VS", "Bateria"');
    expect(result.diagnostics[0]?.subject?.field).toBe('click');
  });

  it('as duas tracks ausentes geram dois erros de uma vez', () => {
    const result = tracksOf(baseXml({ tracks: [{ name: 'Outra' }] }));
    expect(codes(result)).toEqual(['TRACK_NOT_FOUND', 'TRACK_NOT_FOUND']);
  });

  it('track que já tem clips no Arrangement é recusada', () => {
    const result = tracksOf(baseXml({ tracks: [{ name: 'VS', clips: '<AudioClip Id="1" Time="0" />' }, { name: 'Click' }] }));
    expect(codes(result)).toEqual(['TRACK_NOT_EMPTY']);
    expect(result.diagnostics[0]?.message).toContain('precisa estar vazia');
  });

  it('clips só na FreezeSequencer não contam', () => {
    const xml = baseXml().replace(
      /(<FreezeSequencer>[\s\S]*?)<Events \/>/,
      '$1<Events><AudioClip Id="1" Time="0" /></Events>',
    );
    expect(tracksOf(xml).ok).toBe(true);
  });

  it('duas tracks com o mesmo nome são ambíguas', () => {
    const result = tracksOf(baseXml({ tracks: [{ name: 'VS' }, { name: 'VS' }, { name: 'Click' }] }));
    expect(codes(result)).toEqual(['TRACK_AMBIGUOUS']);
  });

  it('track de retorno com o mesmo nome não é track de áudio', () => {
    const xml = baseXml({ tracks: [{ name: 'VS' }] }).replace('A-Reverb &amp; Delay çã', 'Click');
    expect(codes(tracksOf(xml))).toEqual(['TRACK_NOT_FOUND']);
  });
});
