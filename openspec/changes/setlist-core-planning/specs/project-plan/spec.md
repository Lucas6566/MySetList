## Purpose

Define o plano de projeto: o resultado neutro de DAW, em segundos, que descreve tracks, clips e marcadores e que qualquer exportador (Ableton hoje, Reaper depois) traduz para o seu formato.

## ADDED Requirements

### Requirement: Plano é independente de DAW e expresso em segundos
O sistema DEVE (SHALL) expressar posições e comprimentos do plano em segundos e NÃO DEVE (MUST NOT) conter conceitos específicos de um DAW, como beats, identificadores internos ou estruturas de arquivo de projeto.

#### Scenario: Posições em segundos
- **WHEN** uma música de 200 s é seguida por outra
- **THEN** o plano registra a segunda música com início de 200 s, sem nenhuma conversão para beats

### Requirement: Plano tem uma track de VS e uma de Click
O sistema DEVE (SHALL) produzir exatamente duas tracks, uma de VS e outra de Click. O sistema DEVE colocar na track de VS o clip de cada música que tem VS e na track de Click o clip de cada música que tem apenas click, de modo que cada música gere um único clip.

#### Scenario: Duas músicas com VS
- **WHEN** duas músicas, ambas com VS, são planejadas
- **THEN** a track de VS tem dois clips e a track de Click não tem nenhum

#### Scenario: Música só com click entre duas com VS
- **WHEN** uma música só com click está entre duas músicas com VS
- **THEN** a track de VS tem dois clips, a track de Click tem um clip, e os três ocupam trechos consecutivos da linha do tempo

### Requirement: Clip referencia o arquivo original e a duração
O sistema DEVE (SHALL) registrar em cada clip o caminho do arquivo de áudio de origem, o início na linha do tempo e a duração do áudio, e NÃO DEVE (MUST NOT) alterar nem copiar o arquivo durante o planejamento.

#### Scenario: Clip com origem e duração
- **WHEN** um clip de VS é criado no plano
- **THEN** ele traz o caminho do arquivo de VS, o início na linha do tempo e a duração do áudio

### Requirement: Marcador por música
O sistema DEVE (SHALL) produzir um marcador por música, com o nome da música e o instante em que ela começa, na ordem da setlist.

#### Scenario: Marcadores na ordem
- **WHEN** a setlist tem as músicas "A" e "B"
- **THEN** o plano tem os marcadores "A" no início de A e "B" no início de B, nessa ordem

### Requirement: Ganho e saída são opcionais e vazios significam manter o base
O sistema DEVE (SHALL) permitir que cada clip tenha um ganho e que cada track tenha uma saída de áudio, ambos opcionais. Quando ausentes, o plano DEVE significar que o exportador mantém o valor do projeto-base. O sistema DEVE recusar um ganho informado duas vezes para o mesmo clip e um par de saída que não seja um inteiro a partir de 1.

#### Scenario: Sem ganho e sem saída
- **WHEN** a setlist é planejada sem nenhuma configuração de ganho ou de saída
- **THEN** nenhum clip tem ganho e nenhuma track tem saída definidos no plano

#### Scenario: Ganho informado
- **WHEN** um ganho é informado para o clip de uma música só com click
- **THEN** o plano registra esse ganho somente nesse clip

#### Scenario: Ganho repetido para o mesmo clip
- **WHEN** dois ganhos diferentes são informados para o VS da mesma música
- **THEN** o plano falha com um erro que identifica a música, em vez de manter só o último valor

#### Scenario: Par de saída inválido
- **WHEN** a saída da track de VS é informada com o par 0, negativo ou fracionário
- **THEN** o plano falha com um erro que identifica a track
