## Purpose

Define como o sistema gera um projeto do Ableton Live 12 a partir de um plano e de um projeto-base, sem abrir o Live, preservando o base e deixando os áudios dentro da pasta do projeto.

## ADDED Requirements

### Requirement: Gerar a pasta do projeto a partir do projeto-base
O sistema DEVE (SHALL) gerar, em uma pasta de destino informada, um arquivo `.als` válido (XML comprimido com gzip, em UTF-8) e uma pasta de áudios, a partir do plano e do projeto-base.

#### Scenario: Geração bem-sucedida
- **WHEN** um plano com duas músicas e um projeto-base válido são exportados para uma pasta de destino
- **THEN** a pasta contém o arquivo `.als` e os áudios, e o `.als` descomprimido é um XML bem formado

#### Scenario: Destino já contém um projeto
- **WHEN** a pasta de destino já contém um `.als` gerado anteriormente
- **THEN** a exportação falha com um erro que informa o conflito, e nada existente é alterado

### Requirement: Localizar as tracks de VS e de Click pelo nome
O sistema DEVE (SHALL) localizar no projeto-base uma track de áudio para o VS e outra para o click pelos nomes configurados (por padrão "VS" e "Click"), e DEVE falhar com um erro que lista os nomes das tracks de áudio existentes quando uma delas não for encontrada.

#### Scenario: Tracks encontradas
- **WHEN** o projeto-base tem tracks de áudio chamadas "VS" e "Click"
- **THEN** os clips de VS vão para "VS" e os de click para "Click"

#### Scenario: Track ausente
- **WHEN** o projeto-base não tem uma track de áudio chamada "Click"
- **THEN** a exportação falha com um erro que informa o nome procurado e lista as tracks de áudio disponíveis

#### Scenario: Track já contém clips
- **WHEN** a track "VS" do projeto-base já tem clips no Arrangement
- **THEN** a exportação falha com um erro que informa que a track precisa estar vazia

### Requirement: Posicionar clips em sequência, sem warp e com o comprimento exato
O sistema DEVE (SHALL) posicionar cada clip no Arrangement no início indicado pelo plano, convertendo segundos em beats com o tempo do projeto-base (beats = segundos × tempo ÷ 60), com warp desligado e com comprimento igual ao do áudio.

#### Scenario: Conversão para beats
- **WHEN** o projeto-base tem tempo de 120 BPM e a segunda música começa em 200 s
- **THEN** o clip dela começa no beat 400

#### Scenario: Comprimento exato
- **WHEN** um clip de VS tem áudio de 180 s no tempo de 120 BPM
- **THEN** o clip ocupa 360 beats e não tem warp

#### Scenario: Música com VS
- **WHEN** a música tem VS
- **THEN** o clip dela vai para a track de VS e a track de Click não recebe clip dessa música

#### Scenario: Música só com click
- **WHEN** a música não tem VS e tem click
- **THEN** o clip dela vai para a track de Click, a track de VS fica vazia nesse trecho e o trecho seguinte começa logo após

### Requirement: Preservar o projeto-base
O sistema DEVE (SHALL) manter inalterado tudo o que não seja a inclusão dos clips: as demais tracks, o mixer, o roteamento de saída, os dispositivos, a master e o tempo.

#### Scenario: Nada além dos clips muda
- **WHEN** o projeto gerado é comparado com o projeto-base, ignorando os clips incluídos
- **THEN** o conteúdo é equivalente

#### Scenario: Tempo automatizado
- **WHEN** o projeto-base tem automação de tempo
- **THEN** a exportação falha com um erro que informa que só tempo fixo é suportado

#### Scenario: Ganho ou saída no plano
- **WHEN** o plano traz ganho de algum clip ou saída de alguma track
- **THEN** a exportação conclui mantendo o ganho padrão e o roteamento do projeto-base, e devolve um aviso para cada configuração ignorada

### Requirement: Copiar os áudios para dentro do projeto
O sistema DEVE (SHALL) copiar cada arquivo de áudio usado para a pasta de áudios do projeto gerado, sem alterar o conteúdo, e DEVE referenciá-lo por caminho relativo ao projeto, de modo que o projeto continue válido se a pasta for movida.

#### Scenario: Cópia idêntica
- **WHEN** um VS é exportado
- **THEN** o arquivo copiado tem exatamente o mesmo conteúdo do original

#### Scenario: Nomes únicos
- **WHEN** duas músicas diferentes têm arquivos chamados `click.wav` em pastas distintas
- **THEN** os dois são copiados com nomes diferentes e nenhum sobrescreve o outro

#### Scenario: Arquivo repetido
- **WHEN** o mesmo arquivo de origem é usado como click de duas músicas
- **THEN** ele é copiado uma única vez e as duas músicas o referenciam

#### Scenario: Sem dependência do caminho original
- **WHEN** o projeto gerado é inspecionado
- **THEN** nenhuma referência de áudio depende da pasta de origem dos arquivos

### Requirement: Nomes e textos seguros
O sistema DEVE (SHALL) produzir nomes de arquivo válidos no Windows e texto XML corretamente escapado quando os nomes das músicas tiverem acentos ou caracteres especiais.

#### Scenario: Caracteres inválidos no nome
- **WHEN** uma música se chama `Santo: Eis o "Cordeiro" / Ao Vivo`
- **THEN** os arquivos copiados têm nomes válidos no Windows e o `.als` continua bem formado

### Requirement: Recusar projeto-base inválido
O sistema DEVE (SHALL) recusar um projeto-base que não seja um `.als` legível, informando o motivo.

#### Scenario: Arquivo que não é um `.als`
- **WHEN** o projeto-base informado não é um arquivo gzip com XML do Ableton
- **THEN** a exportação falha com um erro que informa que o arquivo não é um projeto Ableton válido

### Requirement: Exigir projeto-base salvo no Live 12
O sistema DEVE (SHALL) aceitar apenas projeto-base salvo no Live 12 e DEVE recusar projetos salvos em versões anteriores, informando a versão encontrada e orientando o usuário a abri-lo no Live 12 e salvá-lo de novo.

#### Scenario: Projeto salvo no Live 8
- **WHEN** o projeto-base foi salvo no Live 8.4.2
- **THEN** a exportação falha com um erro que informa a versão 8.4.2 e orienta a abrir o projeto no Live 12 e salvá-lo de novo

#### Scenario: Projeto salvo no Live 12
- **WHEN** o projeto-base foi salvo no Live 12
- **THEN** a versão é aceita
