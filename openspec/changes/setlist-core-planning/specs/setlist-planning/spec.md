## Purpose

Define como uma setlist é composta (músicas, ordem, áudio de cada música) e como o sistema calcula, de forma determinística, onde cada música começa e quanto tempo ocupa na linha do tempo.

## ADDED Requirements

### Requirement: Setlist é uma lista ordenada de músicas
O sistema DEVE (SHALL) manter a setlist como uma lista ordenada de músicas e DEVE permitir adicionar uma música ao final, remover uma música e mover uma música para outra posição, preservando a ordem relativa das demais.

#### Scenario: Adicionar música
- **WHEN** uma música é adicionada a uma setlist com duas músicas
- **THEN** a setlist passa a ter três músicas e a nova é a última

#### Scenario: Remover música
- **WHEN** a segunda música de uma setlist com três músicas é removida
- **THEN** restam duas músicas, na ordem original, sem a removida

#### Scenario: Reordenar música
- **WHEN** a terceira música é movida para a primeira posição
- **THEN** a ordem passa a ser terceira, primeira, segunda

#### Scenario: Remover música inexistente
- **WHEN** é pedida a remoção de uma música que não está na setlist
- **THEN** a operação falha com um erro que identifica a música e a setlist não muda

### Requirement: Cada música tem VS ou click, nunca os dois
O sistema DEVE (SHALL) exigir que toda música tenha exatamente um áudio: um VS, que já traz o click embutido, ou apenas um click, para a música que não tem VS. Cada música DEVE ter um nome de exibição.

#### Scenario: Música com VS
- **WHEN** uma música é criada com VS e sem click
- **THEN** ela é aceita e ocupa a track de VS no plano

#### Scenario: Música só com click
- **WHEN** uma música é criada sem VS e com click
- **THEN** ela é aceita e ocupa a track de Click no plano

#### Scenario: Música sem áudio
- **WHEN** uma música é criada sem VS e sem click
- **THEN** a criação falha com um erro que informa que a música precisa de um VS ou de um click

#### Scenario: Música com VS e click
- **WHEN** uma música é criada com VS e com click
- **THEN** a criação falha com um erro que informa que a música deve ter apenas um dos dois

### Requirement: Músicas ficam em sequência, sem intervalo
O sistema DEVE (SHALL) posicionar a primeira música no instante zero e cada música seguinte exatamente no instante em que a anterior termina, sem intervalo entre elas e sem alinhamento a compasso.

#### Scenario: Duas músicas em sequência
- **WHEN** a setlist tem uma música de 200 s e outra de 180 s
- **THEN** a primeira começa em 0 s e a segunda em 200 s

#### Scenario: Reordenar muda as posições
- **WHEN** as duas músicas do cenário anterior trocam de ordem
- **THEN** a de 180 s começa em 0 s e a de 200 s em 180 s

### Requirement: Duração da música é a duração do seu áudio
O sistema DEVE (SHALL) calcular a duração ocupada por uma música como a duração do áudio dela, seja um VS ou um click.

#### Scenario: Música com VS
- **WHEN** a música tem um VS de 200,0 s
- **THEN** a música ocupa 200,0 s e a próxima começa em 200,0 s

#### Scenario: Música só com click
- **WHEN** a música tem um click de 960,0 s
- **THEN** a música ocupa 960,0 s

### Requirement: Planejamento é determinístico e rejeita entradas inválidas
O sistema DEVE (SHALL) produzir exatamente o mesmo plano para a mesma entrada. O sistema DEVE recusar o planejamento de uma setlist vazia, de uma setlist com identificadores de música repetidos e de qualquer música cuja duração de áudio não seja um número finito maior que zero, informando qual música e qual duração são inválidas.

#### Scenario: Mesma entrada, mesmo plano
- **WHEN** a mesma setlist e as mesmas durações são planejadas duas vezes
- **THEN** os dois planos são idênticos

#### Scenario: Setlist vazia
- **WHEN** a setlist não tem músicas
- **THEN** o planejamento falha com um erro que informa que a setlist está vazia

#### Scenario: Duração inválida
- **WHEN** o click de uma música tem duração zero
- **THEN** o planejamento falha com um erro que identifica a música e o click

#### Scenario: Identificador repetido
- **WHEN** a setlist, montada diretamente a partir de uma lista, tem duas músicas com o mesmo identificador
- **THEN** o planejamento falha com um erro que identifica a música repetida
