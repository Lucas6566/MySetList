import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const srcDir = join(import.meta.dirname, '..', 'src');
const sources = readdirSync(srcDir)
  .filter((file) => file.endsWith('.ts'))
  .map((file) => ({ file, text: readFileSync(join(srcDir, file), 'utf8') }));

describe('O core é puro: sem I/O e sem conhecimento de DAW', () => {
  it('só importa módulos do próprio pacote', () => {
    for (const { file, text } of sources) {
      const specifiers = [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
      for (const specifier of specifiers) {
        expect(specifier, `${file} importa ${specifier}`).toMatch(/^\.\//);
      }
    }
  });

  it('não usa APIs de sistema de arquivos, rede nem processo', () => {
    for (const { file, text } of sources) {
      expect(text, file).not.toMatch(/\b(readFile|writeFile|createReadStream|fetch\(|process\.|child_process)\b/);
    }
  });
});
