## Why

Com o núcleo, a validação e o exportador prontos, falta uma forma de usá-los de ponta a ponta. Uma linha de comando permite validar a geração do `.als` com duas músicas reais, sem esperar pela interface, e serve de base estável para a interface React e para outros clientes depois.

## What Changes

- Novo **caso de uso de geração** no pacote `engine`: recebe a lista de músicas, o projeto-base e o destino e executa validação, planejamento e exportação, devolvendo o resultado e todos os diagnósticos.
- Novo **comando de linha** `generate`, que lê um manifesto JSON com a setlist (nome e o caminho do VS ou do click de cada música, nunca os dois), o projeto-base e a pasta de saída.
- Mensagens de erro em português, todas de uma vez, com código de saída diferente de zero e nenhum arquivo gerado quando houver erro.
- Resumo ao final: início de cada música na linha do tempo e caminho do `.als` gerado.
- Documentação curta de uso, com um manifesto de exemplo.

Não faz parte desta change: interface React, biblioteca de clicks por BPM, normalização, marcadores, outros DAWs.

## Capabilities

### New Capabilities
- `cli-generate`: geração de um projeto Ableton por linha de comando a partir de um manifesto de setlist, com relatório de erros e resumo.

### Modified Capabilities

Nenhuma.

## Impact

- Novos pacotes `packages/engine` e `packages/cli`.
- Une `core`, `inputs` e `exporter-ableton`; não altera o comportamento deles.
- É o primeiro ponto de verificação ponta a ponta do protótipo.
