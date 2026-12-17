## Why

O planejamento (change `setlist-core-planning`) precisa da duração real de cada VS e de cada click, e o usuário informa apenas caminhos de arquivo. Caminhos errados, arquivos corrompidos ou formatos que o Live não aceita precisam virar mensagens claras antes de qualquer geração, para que o usuário corrija e tente de novo.

## What Changes

- Nova **sonda de áudio** que lê, sem alterar o arquivo, a duração, a taxa de amostragem e o número de canais de WAV, AIFF, FLAC, Ogg Vorbis e MP3.
- Nova **validação de entradas**: confere se cada caminho informado existe, é um arquivo e pode ser lido, e se o áudio é aceito.
- A validação **reúne todos os problemas de uma vez**, cada um com a música, o campo (VS ou click), o caminho e uma mensagem em português. Com qualquer erro bloqueante, nada é entregue ao planejamento.
- Para uma setlist válida, entrega as músicas já resolvidas (caminho e duração em segundos) no formato que o planejador usa.
- Novo pacote `inputs` no monorepo.

Não faz parte desta change: biblioteca de clicks por BPM, conversão ou decodificação de áudio, medição de volume, geração de `.als`.

## Capabilities

### New Capabilities
- `audio-probe`: leitura das propriedades de um arquivo de áudio (duração, taxa, canais) e recusa de arquivos que o Ableton não aceita.
- `input-validation`: verificação dos caminhos e dos áudios de uma setlist, com todos os problemas reportados de uma vez e músicas resolvidas para o planejamento.

### Modified Capabilities

Nenhuma.

## Impact

- Novo pacote `packages/inputs`, que depende do `core` e da biblioteca `music-metadata`.
- Acessa o sistema de arquivos apenas para leitura.
- Habilita as changes seguintes: `ableton-als-export` e `cli-generate`.
