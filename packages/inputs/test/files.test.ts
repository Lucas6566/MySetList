import { mkdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkReadableFile } from '../src/index.js';
import { useTempDir } from './helpers.js';

const temp = useTempDir('Playbacks e Clicks');

describe('Conferir se cada caminho existe e é um arquivo legível', () => {
  it('caminho inexistente gera erro que cita o caminho digitado', async () => {
    const typed = join(temp.path, 'nao-existe.wav');
    const result = await checkReadableFile(typed);
    expect(result.ok).toBe(false);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]?.code).toBe('FILE_NOT_FOUND');
    expect(result.diagnostics[0]?.message).toContain('não foi encontrado');
    expect(result.diagnostics[0]?.message).toContain(typed);
    expect(result.diagnostics[0]?.subject?.path).toBe(typed);
  });

  it('caminho que aponta para uma pasta informa que é uma pasta', async () => {
    const folder = join(temp.path, 'subpasta');
    mkdirSync(folder);
    const result = await checkReadableFile(folder);
    expect(result.ok).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('PATH_IS_DIRECTORY');
    expect(result.diagnostics[0]?.message).toContain('pasta');
  });

  it('caminho com espaços e letras acentuadas é aceito e devolvido como absoluto', async () => {
    const file = temp.write('Santo é o Senhor - Ressurreição (VS).wav', 'x');
    const result = await checkReadableFile(file);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(isAbsolute(result.value)).toBe(true);
      expect(result.value).toBe(file);
    }
  });

  it('caminho relativo é resolvido para absoluto', async () => {
    const result = await checkReadableFile('package.json');
    expect(result.ok).toBe(true);
    if (result.ok) expect(isAbsolute(result.value)).toBe(true);
  });

  it('caminho dentro de um arquivo (ENOTDIR) é tratado como não encontrado', async () => {
    const file = temp.write('arquivo.txt', 'x');
    const result = await checkReadableFile(join(file, 'dentro.wav'));
    expect(result.diagnostics[0]?.code).toBe('FILE_NOT_FOUND');
  });
});
