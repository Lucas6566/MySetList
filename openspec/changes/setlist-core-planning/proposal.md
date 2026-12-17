## Why

Antes de gerar qualquer arquivo de DAW é preciso ter, de forma testável e sem I/O, o modelo de setlist e o cálculo de onde cada música cai na linha do tempo. Hoje não existe código. Esta change cria essa base, independente de Ableton, para que o exportador `.als` e, depois, o `.rpp` apenas traduzam um plano já pronto.

## What Changes

- Novo modelo de **setlist**: lista ordenada de músicas, com operações de adicionar, remover e reordenar.
- Cada música tem **um único áudio**: um **VS**, que já traz o click embutido, ou apenas um **click**, para a música que não tem VS. Ter os dois é um erro.
- Novo **planejamento sequencial**: cada música começa exatamente onde a anterior termina; a duração ocupada é a duração do áudio da música.
- Novo **plano de projeto neutro de DAW**, em segundos: duas tracks (VS e Click), clips posicionados, um marcador por música e campos opcionais de ganho e de saída que, quando vazios, significam "manter o que o projeto-base já tem".
- Estrutura inicial do monorepo TypeScript com o pacote `core` (sem dependência de sistema de arquivos, de áudio ou de DAW).

Não faz parte desta change: leitura de áudio, validação de caminhos, geração de `.als`, CLI, interface, normalização de volume.

## Capabilities

### New Capabilities
- `setlist-planning`: modelo da setlist (músicas, ordem, VS ou click por música) e cálculo determinístico do início e da duração de cada música, uma logo após a outra.
- `project-plan`: formato de saída do planejamento, neutro de DAW e em segundos, que os exportadores consomem.

### Modified Capabilities

Nenhuma.

## Impact

- Cria o workspace do monorepo e o pacote `core`.
- Sem dependências em tempo de execução além da linguagem; testes automatizados do próprio pacote.
- Base para as changes seguintes: `audio-probe-validation`, `ableton-als-export` e `cli-generate`.
