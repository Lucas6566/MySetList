import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    // Os testes usam o código-fonte dos pacotes do workspace, sem precisar compilar antes.
    alias: {
      '@mysetlist/core': fromRoot('./packages/core/src/index.ts'),
      '@mysetlist/inputs': fromRoot('./packages/inputs/src/index.ts'),
      '@mysetlist/exporter-ableton': fromRoot('./packages/exporter-ableton/src/index.ts'),
      '@mysetlist/engine': fromRoot('./packages/engine/src/index.ts'),
    },
  },
  test: {
    include: ['packages/*/test/**/*.test.ts'],
    // A suíte inteira roda em ~1 s, então o cache de transformação em disco não ganha nada. Ele estava
    // presente (e a falha sumia sozinha em ~30 s) nas vezes em que todos os arquivos falharam com
    // "Vitest failed to find the current suite" / "reading 'config'", logo após mudanças em muitos arquivos.
    fsModuleCache: false,
  },
});
