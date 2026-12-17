## Purpose

Define como o sistema confere os caminhos e os áudios informados pelo usuário e como apresenta os problemas, para que o usuário os corrija antes de qualquer geração.

## ADDED Requirements

### Requirement: Conferir se cada caminho existe e é um arquivo legível
O sistema DEVE (SHALL) conferir, para o áudio de cada música (o VS ou o click), se o caminho existe, se aponta para um arquivo e se pode ser lido, e DEVE gerar um erro quando alguma dessas condições falhar.

#### Scenario: Caminho inexistente
- **WHEN** o caminho do VS de uma música não existe
- **THEN** é gerado um erro que informa o nome da música, que o campo é o VS e o caminho digitado

#### Scenario: Caminho aponta para uma pasta
- **WHEN** o caminho do click aponta para uma pasta
- **THEN** é gerado um erro que informa que o caminho é uma pasta e não um arquivo

#### Scenario: Caminho com espaços e acentos
- **WHEN** o caminho de um arquivo contém espaços e letras acentuadas e o arquivo existe
- **THEN** o arquivo é aceito sem erro

#### Scenario: Espaços nas pontas do caminho
- **WHEN** o caminho colado tem espaços ou tabulações antes ou depois e o arquivo existe
- **THEN** o arquivo é aceito, usando o caminho sem esses espaços

### Requirement: Reportar todos os problemas de uma vez
O sistema DEVE (SHALL) reunir os problemas de todas as músicas e de todos os campos em uma única resposta, sem parar no primeiro erro. Cada problema DEVE trazer a música, o campo, o caminho e uma mensagem em português.

#### Scenario: Três problemas em três músicas
- **WHEN** a primeira música tem VS inexistente, a segunda tem click com mais de dois canais e a terceira tem click inexistente
- **THEN** a resposta traz exatamente três erros, cada um identificando a música e o campo

#### Scenario: Falha inesperada na leitura do áudio
- **WHEN** a leitura do áudio de uma música falha de forma inesperada e a música seguinte tem um caminho inexistente
- **THEN** a resposta traz um erro para cada uma das duas músicas, em vez de interromper na primeira

### Requirement: Cada música informa um VS ou um click, nunca os dois
O sistema DEVE (SHALL) exigir que cada música informe exatamente um caminho de áudio, o do VS ou o do click, e DEVE gerar um erro quando nenhum ou ambos forem informados.

#### Scenario: Música sem nenhum áudio
- **WHEN** uma música não informa VS nem click
- **THEN** é gerado um erro que informa o nome da música e que ela precisa de um VS ou de um click

#### Scenario: Música com VS e click
- **WHEN** uma música informa VS e click ao mesmo tempo
- **THEN** é gerado um erro que informa o nome da música e que apenas um dos dois pode ser informado

### Requirement: Nada segue adiante com erro bloqueante
O sistema DEVE (SHALL) indicar que a setlist não pode ser gerada sempre que houver ao menos um erro, e NÃO DEVE (MUST NOT) entregar músicas resolvidas ao planejamento nesse caso.

#### Scenario: Setlist com um erro
- **WHEN** uma setlist de duas músicas tem um erro em uma delas
- **THEN** o resultado indica que não pode ser gerada e não traz músicas resolvidas

### Requirement: Entregar músicas resolvidas quando tudo é válido
O sistema DEVE (SHALL) entregar, para uma setlist sem erros, cada música com o caminho e a duração em segundos do seu áudio (VS ou click), na mesma ordem em que foram informadas.

#### Scenario: Setlist válida
- **WHEN** uma setlist de duas músicas com arquivos válidos é conferida
- **THEN** o resultado traz as duas músicas, na ordem informada, com caminho e duração de cada arquivo
