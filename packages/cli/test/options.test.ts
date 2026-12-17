import { describe, expect, it } from 'vitest';
import { parseArguments } from '../src/options.js';

const messages = (result: { diagnostics: { message: string }[] }) => result.diagnostics.map((d) => d.message).join(' | ');

describe('Ler a linha de comando', () => {
  it('generate com o manifesto e nada mais', () => {
    expect(parseArguments(['generate', 'setlist.json'])).toMatchObject({
      ok: true,
      value: { command: 'generate', manifestPath: 'setlist.json', overrides: {} },
    });
  });

  it('as opções longas e curtas viram sobrescritas do manifesto', () => {
    const long = parseArguments([
      'generate', 'setlist.json',
      '--base', 'b.als', '--output', 'saida', '--name', 'Culto', '--track-vs', 'Playback', '--track-click', 'Guia',
    ]);
    const short = parseArguments(['generate', 'setlist.json', '-b', 'b.als', '-o', 'saida', '-n', 'Culto', '--track-vs', 'Playback', '--track-click', 'Guia']);
    const expected = { base: 'b.als', output: 'saida', name: 'Culto', trackVs: 'Playback', trackClick: 'Guia' };
    expect(long).toMatchObject({ ok: true, value: { overrides: expected } });
    expect(short).toEqual(long);
  });

  it('as opções podem vir antes do manifesto', () => {
    expect(parseArguments(['generate', '--name', 'Culto', 'setlist.json'])).toMatchObject({
      ok: true,
      value: { manifestPath: 'setlist.json', overrides: { name: 'Culto' } },
    });
  });

  it('só as opções informadas aparecem nas sobrescritas', () => {
    const result = parseArguments(['generate', 'setlist.json', '--name', 'Culto']);
    expect(result.ok && result.value.command === 'generate' && Object.keys(result.value.overrides)).toEqual(['name']);
  });

  it('apara os valores das opções e recusa valor em branco (não vira "pasta atual" nem nome vazio)', () => {
    expect(parseArguments(['generate', 'a.json', '--name', '  Culto  '])).toMatchObject({
      ok: true,
      value: { overrides: { name: 'Culto' } },
    });

    const one = parseArguments(['generate', 'a.json', '-o', '']);
    expect(one.ok).toBe(false);
    expect(one.diagnostics[0]?.code).toBe('USAGE_ERROR');
    expect(messages(one)).toBe('A opção "--output" não pode ficar em branco.');

    const two = parseArguments(['generate', 'a.json', '--name', '   ', '--track-vs', '']);
    expect(messages(two)).toBe('As opções "--name" e "--track-vs" não podem ficar em branco.');
  });

  it('--help (ou -h) pede a ajuda, mesmo com outros argumentos', () => {
    for (const argv of [['--help'], ['-h'], ['generate', '--help'], ['generate', 'setlist.json', '-h']]) {
      expect(parseArguments(argv)).toMatchObject({ ok: true, value: { command: 'help' } });
    }
  });

  it('sem argumentos é erro de uso, não ajuda', () => {
    const result = parseArguments([]);
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('USAGE_ERROR');
    expect(messages(result)).toContain('mysetlist generate');
  });

  it('comando desconhecido é erro de uso e diz qual comando existe', () => {
    const result = parseArguments(['gerar', 'setlist.json']);
    expect(result.ok).toBe(false);
    expect(messages(result)).toContain('"gerar"');
    expect(messages(result)).toContain('generate');
  });

  it('generate sem manifesto é erro de uso', () => {
    const result = parseArguments(['generate']);
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('USAGE_ERROR');
    expect(messages(result)).toContain('manifesto');
  });

  it('argumentos a mais depois do manifesto são erro de uso', () => {
    const result = parseArguments(['generate', 'a.json', 'b.json']);
    expect(result.ok).toBe(false);
    expect(messages(result)).toContain('b.json');
  });

  it('opção desconhecida e opção sem valor viram mensagens em português', () => {
    const unknown = parseArguments(['generate', 'a.json', '--tempo', '120']);
    expect(unknown.ok).toBe(false);
    expect(messages(unknown)).toBe('A opção "--tempo" não existe. Use --help para ver as opções.');

    const missing = parseArguments(['generate', 'a.json', '--output']);
    expect(missing.ok).toBe(false);
    expect(messages(missing)).toBe('A opção "--output" precisa de um valor.');

    const missingShort = parseArguments(['generate', 'a.json', '-o']);
    expect(messages(missingShort)).toBe('A opção "--output" precisa de um valor.');

    const unknownShort = parseArguments(['generate', 'a.json', '-x']);
    expect(messages(unknownShort)).toBe('A opção "-x" não existe. Use --help para ver as opções.');

    const withValue = parseArguments(['generate', 'a.json', '--help=1']);
    expect(messages(withValue)).toBe('A opção "--help" não recebe valor.');
  });
});
