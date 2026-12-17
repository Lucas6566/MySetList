import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseManifest } from '../src/manifest.js';

const manifestPath = join(import.meta.dirname, 'pasta do culto', 'setlist.json');
const folder = dirname(manifestPath);

const parse = (data: unknown) => parseManifest(typeof data === 'string' ? data : JSON.stringify(data), manifestPath);
const codes = (result: { diagnostics: { code: string }[] }) => result.diagnostics.map((d) => d.code);

const valid = {
  base: 'base.als',
  output: 'saida',
  tracks: { vs: 'Playback', click: 'Guia' },
  songs: [
    { name: 'Música 1', vs: 'vs/musica1.wav' },
    { name: 'Música 2', click: 'click/120.mp3' },
  ],
};

describe('Ler o manifesto', () => {
  it('lê base, saída, tracks e as músicas na ordem do arquivo', () => {
    const result = parse(valid);
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    if (!result.ok) return;
    expect(result.value.songs.map((s) => s.name)).toEqual(['Música 1', 'Música 2']);
    expect(result.value.tracks).toEqual({ vs: 'Playback', click: 'Guia' });
  });

  it('caminhos relativos valem a partir da pasta do manifesto', () => {
    const result = parse(valid);
    if (!result.ok) throw new Error('falhou');
    expect(result.value.base).toBe(join(folder, 'base.als'));
    expect(result.value.output).toBe(join(folder, 'saida'));
    expect(result.value.songs[0]?.vs).toBe(join(folder, 'vs', 'musica1.wav'));
    expect(result.value.songs[1]?.click).toBe(join(folder, 'click', '120.mp3'));
  });

  it('caminhos absolutos são mantidos', () => {
    const absolute = resolve(folder, '..', 'outro lugar', 'Santo (VS).wav');
    const result = parse({ ...valid, songs: [{ name: 'Santo', vs: absolute }] });
    if (!result.ok) throw new Error('falhou');
    expect(result.value.songs[0]?.vs).toBe(absolute);
  });

  it('aceita espaços e acentos nos caminhos', () => {
    const result = parse({ ...valid, songs: [{ name: 'Ação', vs: 'Músicas do Domingo/Aleluia — Ação (VS).wav' }] });
    if (!result.ok) throw new Error('falhou');
    expect(result.value.songs[0]?.vs).toBe(join(folder, 'Músicas do Domingo', 'Aleluia — Ação (VS).wav'));
  });

  it('música só com click é aceita, sem VS', () => {
    const result = parse({ ...valid, songs: [{ name: 'Pad', click: 'click/120.mp3' }] });
    if (!result.ok) throw new Error('falhou');
    expect(result.value.songs[0]).toEqual({ name: 'Pad', click: join(folder, 'click', '120.mp3') });
  });

  it('o nome do projeto é o do manifesto, ou o nome do arquivo quando não informado', () => {
    const named = parse({ ...valid, name: 'Culto de Domingo' });
    const unnamed = parse(valid);
    if (!named.ok || !unnamed.ok) throw new Error('falhou');
    expect(named.value.name).toBe('Culto de Domingo');
    expect(unnamed.value.name).toBe('setlist');
  });

  it('tracks, base e saída são opcionais no manifesto (podem vir por opção do comando)', () => {
    const result = parse({ songs: [{ name: 'A', vs: 'a.wav' }] });
    if (!result.ok) throw new Error('falhou');
    expect(result.value.base).toBeUndefined();
    expect(result.value.output).toBeUndefined();
    expect(result.value.tracks).toEqual({});
  });

  it('aceita arquivo salvo com BOM (comum no Bloco de Notas)', () => {
    expect(parse(`﻿${JSON.stringify(valid)}`).ok).toBe(true);
  });
});

describe('Recusar manifesto inválido, dizendo qual campo', () => {
  it('JSON malformado informa que é inválido e em que ponto', () => {
    const result = parse('{ "songs": [ { "name": "A" } ');
    expect(codes(result)).toEqual(['MANIFEST_INVALID_JSON']);
    const message = result.diagnostics[0]?.message ?? '';
    expect(message).toContain('não é um JSON válido');
    expect(message).toMatch(/position|posição|line|column/i);
    expect(result.diagnostics[0]?.subject?.path).toBe(manifestPath);
  });

  it.each([['uma lista', '[]'], ['um texto', '"oi"'], ['null', 'null']])('raiz que é %s', (_label, text) => {
    expect(codes(parse(text))).toEqual(['MANIFEST_INVALID_JSON']);
  });

  it('setlist vazia', () => {
    const result = parse({ ...valid, songs: [] });
    expect(codes(result)).toEqual(['MANIFEST_EMPTY_SETLIST']);
    expect(result.diagnostics[0]?.message).toContain('setlist está vazia');
  });

  it('sem o campo songs', () => {
    const result = parse({ base: 'b.als' });
    expect(codes(result)).toEqual(['MANIFEST_FIELD_MISSING']);
    expect(result.diagnostics[0]?.message).toContain('"songs"');
  });

  it('songs que não é lista', () => {
    expect(codes(parse({ songs: 'musicas' }))).toEqual(['MANIFEST_INVALID_FIELD']);
  });

  it('campo de tipo errado identifica o campo', () => {
    const result = parse({ ...valid, base: 42, output: true });
    expect(codes(result)).toEqual(['MANIFEST_INVALID_FIELD', 'MANIFEST_INVALID_FIELD']);
    expect(result.diagnostics[0]?.message).toContain('"base"');
    expect(result.diagnostics[1]?.message).toContain('"output"');
  });

  it('música sem nome, com nome em branco ou de tipo errado', () => {
    const result = parse({ ...valid, songs: [{ vs: 'a.wav' }, { name: '   ', vs: 'b.wav' }, { name: 7, vs: 'c.wav' }] });
    expect(codes(result)).toEqual(['MANIFEST_FIELD_MISSING', 'MANIFEST_FIELD_MISSING', 'MANIFEST_INVALID_FIELD']);
    expect(result.diagnostics[0]?.message).toContain('songs[0]');
    expect(result.diagnostics[1]?.message).toContain('songs[1].name');
    expect(result.diagnostics[2]?.message).toContain('songs[2].name');
  });

  it('caminho de VS que não é texto identifica música e campo', () => {
    const result = parse({ ...valid, songs: [{ name: 'A', vs: ['a.wav'] }] });
    expect(codes(result)).toEqual(['MANIFEST_INVALID_FIELD']);
    expect(result.diagnostics[0]?.message).toContain('songs[0].vs');
  });

  it('item da lista que não é objeto', () => {
    expect(codes(parse({ ...valid, songs: ['musica.wav'] }))).toEqual(['MANIFEST_INVALID_FIELD']);
  });

  it('tracks que não é objeto, e track com tipo errado', () => {
    expect(codes(parse({ ...valid, tracks: 'VS' }))).toEqual(['MANIFEST_INVALID_FIELD']);
    expect(codes(parse({ ...valid, tracks: { vs: 3 } }))).toEqual(['MANIFEST_INVALID_FIELD']);
  });

  it('reúne todos os erros de uma vez', () => {
    const result = parse({ base: 1, songs: [{ vs: 'a.wav' }, 'x'] });
    expect(result.diagnostics.length).toBe(3);
  });
});

describe('Regras das músicas ficam para o motor', () => {
  it('música sem VS nem click passa pela leitura (o motor é quem a recusa, com o nome da música)', () => {
    const result = parse({ ...valid, songs: [{ name: 'Sem áudio' }] });
    expect(result.ok).toBe(true);
  });

  it('música com VS e click passa pela leitura e preserva os dois caminhos', () => {
    const result = parse({ ...valid, songs: [{ name: 'Os dois', vs: 'a.wav', click: 'b.mp3' }] });
    if (!result.ok) throw new Error('falhou');
    expect(result.value.songs[0]).toMatchObject({ vs: join(folder, 'a.wav'), click: join(folder, 'b.mp3') });
  });
});

describe('Campos desconhecidos', () => {
  it('avisam (mas não impedem) para ajudar a achar erros de digitação', () => {
    const result = parse({ ...valid, songs: [{ name: 'A', vs: 'a.wav', clic: 'x.mp3' }], extra: 1 });
    expect(result.ok).toBe(true);
    expect(codes(result)).toEqual(['MANIFEST_UNKNOWN_FIELD', 'MANIFEST_UNKNOWN_FIELD']);
    expect(result.diagnostics.every((d) => d.severity === 'warning')).toBe(true);
    expect(result.diagnostics.map((d) => d.message).join(' ')).toContain('"extra"');
    expect(result.diagnostics.map((d) => d.message).join(' ')).toContain('"songs[0].clic"');
  });
});
