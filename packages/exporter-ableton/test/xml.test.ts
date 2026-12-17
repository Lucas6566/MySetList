import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { canonicalXml, childElement, descend, parseXml, serializeXml } from '../src/xml.js';
import { baseXml } from './helpers.js';

describe('Ida e volta do XML do Ableton (critério de escolha da biblioteca)', () => {
  it('ler e escrever o projeto-base preserva a estrutura', () => {
    const original = baseXml();
    const roundTrip = serializeXml(parseXml(original));
    expect(canonicalXml(parseXml(roundTrip))).toBe(canonicalXml(parseXml(original)));
  });

  it('preserva acentos, entidades e atributos com aspas simples', () => {
    const document = parseXml(serializeXml(parseXml(baseXml())));
    const viewData = document.getElementsByTagName('ViewData').item(0);
    expect(viewData?.getAttribute('Value')).toBe('{"modo": "tocar", "notas": [36]}');
    const returnName = document.getElementsByTagName('ReturnTrack').item(0);
    const effective = returnName === null ? undefined : descend(returnName, 'Name', 'EffectiveName');
    expect(effective?.getAttribute('Value')).toBe('A-Reverb & Delay çã');
  });

  it('mantém a declaração XML e os atributos da raiz', () => {
    const text = serializeXml(parseXml(baseXml()));
    expect(text.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    const root = parseXml(text).documentElement;
    expect(root?.getAttribute('Creator')).toBe('Ableton Live 12.1d1');
    expect(root?.getAttribute('MinorVersion')).toBe('12.0_12117');
  });

  it('recusa XML malformado em vez de consertar em silêncio', () => {
    expect(() => parseXml('<Ableton><LiveSet></Ableton>')).toThrow();
  });

  it('childElement e descend só olham filhos diretos', () => {
    const root = parseXml(baseXml()).documentElement;
    if (root === null) throw new Error('sem raiz');
    expect(childElement(root, 'LiveSet')).toBeDefined();
    expect(childElement(root, 'Tracks')).toBeUndefined();
    expect(descend(root, 'LiveSet', 'Tracks')).toBeDefined();
  });
});

// Evidência com arquivos reais do Live (opcional): só roda onde o Live 12 está instalado.
const defaultSet = join(process.env['APPDATA'] ?? '', 'Ableton', 'Live 12.1.1', 'Preferences', 'BaseFiles', 'DefaultLiveSet.als');
describe.skipIf(!existsSync(defaultSet))('Ida e volta de um .als real do Live 12', () => {
  it('o DefaultLiveSet.als mantém a estrutura ao ser lido e escrito', () => {
    const text = gunzipSync(readFileSync(defaultSet)).toString('utf8');
    const document = parseXml(text);
    const again = parseXml(serializeXml(document));
    expect(canonicalXml(again)).toBe(canonicalXml(document));
  });
});
