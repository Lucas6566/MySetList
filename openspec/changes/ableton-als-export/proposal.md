## Why

É o coração do produto e o maior risco técnico: gerar um projeto do Ableton Live (`.als`) sem abrir o Live, com as músicas posicionadas no Arrangement e sem perder as configurações do projeto-base do usuário. O objetivo desta primeira entrega é validar que essa geração é confiável.

## What Changes

- Novo **exportador Ableton**: recebe o plano de projeto (change `setlist-core-planning`) e um projeto-base `.als` do usuário e gera um novo projeto.
- O exportador **preenche o projeto-base**: injeta os clips nas tracks de VS e de Click que já existem nele, sem recriar o projeto. Mixer, roteamento, master e tempo do base ficam como estão.
- Os clips são posicionados no Arrangement em sequência, **sem warp**, com o comprimento exato do áudio. A conversão de segundos para beats usa o tempo do projeto-base.
- Os arquivos de áudio são **copiados bit a bit** para a pasta do projeto gerado e referenciados por caminho relativo, de modo que o projeto não dependa dos caminhos originais.
- O resultado é uma pasta de projeto com o `.als` comprimido e os áudios.
- Verificação final no Live real, com o `.als` capturado pelo usuário como referência.

Não faz parte desta change: marcadores e atalhos de teclado, roteamento de saída, normalização de volume, CLI e interface, exportação para Reaper.

## Capabilities

### New Capabilities
- `ableton-export`: geração de um projeto Ableton Live 12 a partir de um plano e de um projeto-base, preservando o base e copiando os áudios para dentro do projeto.

### Modified Capabilities

Nenhuma.

## Impact

- Novo pacote `packages/exporter-ableton`; o `core` ganha a interface de exportador.
- Escreve em disco (pasta de destino) e lê o projeto-base e os áudios de origem.
- Depende de um `.als` real capturado do Live para fechar detalhes do formato (veja `design.md`).
- Habilita a change `cli-generate`.
