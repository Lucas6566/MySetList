## Purpose

Define como o sistema lê as propriedades de um arquivo de áudio (duração, taxa de amostragem e canais) e quais arquivos recusa, sempre sem modificar o arquivo.

## ADDED Requirements

### Requirement: Ler duração, taxa de amostragem e canais
O sistema DEVE (SHALL) ler de um arquivo de áudio a duração em segundos, a taxa de amostragem em Hz e o número de canais, para arquivos WAV, AIFF, FLAC, Ogg Vorbis e MP3.

#### Scenario: WAV estéreo
- **WHEN** é lido um WAV estéreo de 44100 Hz com 10 s de áudio
- **THEN** o resultado informa 2 canais, 44100 Hz e duração de 10 s com erro de no máximo uma amostra

#### Scenario: MP3 longo sem duração no cabeçalho
- **WHEN** é lido um MP3 longo, de vários minutos, cujo cabeçalho não traz a duração
- **THEN** o resultado informa a duração calculada a partir do conteúdo, e não um valor vazio

#### Scenario: Arquivo não é modificado
- **WHEN** qualquer arquivo é lido pela sonda
- **THEN** o conteúdo e a data de modificação do arquivo permanecem iguais

### Requirement: Recusar formato não suportado
O sistema DEVE (SHALL) recusar arquivos que não sejam de um dos formatos suportados e DEVE informar o formato encontrado e a lista dos suportados.

#### Scenario: Arquivo de texto
- **WHEN** é lido um arquivo de texto com extensão `.wav`
- **THEN** a leitura falha com um erro que informa que o conteúdo não é um áudio suportado

#### Scenario: Arquivo de outro tipo com extensão de áudio
- **WHEN** é lido um PNG, um PDF ou um ZIP com extensão `.wav`
- **THEN** a leitura falha com o mesmo erro de formato não suportado (e não com o de arquivo corrompido)

#### Scenario: Extensão não suportada
- **WHEN** é lido um arquivo `.wma`
- **THEN** a leitura falha com um erro que lista os formatos suportados

### Requirement: Recusar áudio com mais de dois canais
O sistema DEVE (SHALL) recusar áudio com mais de dois canais, porque o Ableton só aceita mono e estéreo, e DEVE informar quantos canais o arquivo tem.

#### Scenario: Seis canais
- **WHEN** é lido um WAV de seis canais
- **THEN** a leitura falha com um erro que informa que o arquivo tem 6 canais e que só mono e estéreo são aceitos

### Requirement: Recusar arquivo vazio, corrompido ou sem duração
O sistema DEVE (SHALL) recusar um arquivo vazio, corrompido ou cuja duração não possa ser determinada, e DEVE informar o motivo.

#### Scenario: Arquivo vazio
- **WHEN** é lido um arquivo de 0 bytes
- **THEN** a leitura falha com um erro que informa que o arquivo está vazio

#### Scenario: Arquivo truncado
- **WHEN** é lido um WAV cujo cabeçalho está incompleto
- **THEN** a leitura falha com um erro que informa que o áudio está corrompido ou incompleto
