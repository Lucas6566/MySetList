## Purpose

Define como o usuário gera um projeto Ableton por linha de comando a partir de um manifesto de setlist, e como o sistema relata erros e resultados.

## ADDED Requirements

### Requirement: Gerar o projeto a partir de um manifesto
O sistema DEVE (SHALL) oferecer um comando `generate` que lê um manifesto JSON com a lista de músicas, o projeto-base e a pasta de saída, e gera o projeto Ableton. A ordem das músicas no manifesto DEVE ser a ordem da setlist.

#### Scenario: Duas músicas válidas
- **WHEN** o comando é executado com um manifesto de duas músicas com VS existentes e um projeto-base válido
- **THEN** o projeto é gerado na pasta de saída, as músicas ficam na ordem do manifesto e o comando termina com código de saída zero

#### Scenario: Caminhos relativos
- **WHEN** o manifesto usa caminhos relativos
- **THEN** eles são resolvidos a partir da pasta onde o manifesto está

#### Scenario: Música só com click
- **WHEN** uma música do manifesto informa um click e não informa VS
- **THEN** ela é aceita e o click dela é incluído na track de Click

### Requirement: Relatar todos os problemas de uma vez
O sistema DEVE (SHALL) exibir em português todos os problemas encontrados nos arquivos e no projeto-base, cada um com a música e o campo quando aplicável, DEVE terminar com código de saída diferente de zero e NÃO DEVE (MUST NOT) gerar nenhum arquivo quando houver erro.

#### Scenario: Vários erros
- **WHEN** o manifesto tem um VS inexistente e outra música com click de mais de dois canais
- **THEN** os dois erros são exibidos na mesma execução, o código de saída é diferente de zero e nenhuma pasta de projeto é criada

#### Scenario: Destino já existente
- **WHEN** a pasta de saída já contém um projeto gerado
- **THEN** o comando informa o conflito e termina com código de saída diferente de zero, sem alterar nada

### Requirement: Validar o manifesto
O sistema DEVE (SHALL) validar o manifesto antes de qualquer outra coisa e DEVE informar qual campo está inválido ou ausente.

#### Scenario: JSON malformado
- **WHEN** o arquivo do manifesto não é um JSON válido
- **THEN** o comando informa que o manifesto é inválido e em que ponto, e termina com código de saída diferente de zero

#### Scenario: Música sem áudio
- **WHEN** uma música do manifesto não informa VS nem click
- **THEN** o comando informa o nome da música e que ela precisa de um VS ou de um click

#### Scenario: Música com VS e click
- **WHEN** uma música do manifesto informa VS e click ao mesmo tempo
- **THEN** o comando informa o nome da música e que apenas um dos dois pode ser informado

#### Scenario: Setlist vazia
- **WHEN** o manifesto não tem músicas
- **THEN** o comando informa que a setlist está vazia

### Requirement: Resumir o resultado
O sistema DEVE (SHALL) exibir, após uma geração bem-sucedida, o caminho do arquivo `.als` e, para cada música, o nome e o instante de início no formato minutos e segundos.

#### Scenario: Resumo
- **WHEN** a geração termina com sucesso
- **THEN** a saída traz o caminho do `.als` e uma linha por música com nome e início

### Requirement: Configuração por manifesto e opções
O sistema DEVE (SHALL) receber o projeto-base, a pasta de saída e os nomes das tracks de VS e de Click pelo manifesto ou por opções do comando, sem valores fixos no código, e DEVE oferecer ajuda de uso.

#### Scenario: Nomes de track configurados
- **WHEN** o manifesto informa que as tracks do projeto-base se chamam "Playback" e "Guia"
- **THEN** os clips são colocados nessas tracks

#### Scenario: Ajuda
- **WHEN** o comando é executado com a opção de ajuda
- **THEN** é exibida a forma de uso e um exemplo de manifesto
