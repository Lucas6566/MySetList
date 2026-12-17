## Context

Depende de `setlist-core-planning` (tipo de música, referência de áudio e diagnóstico). Motivação e escopo em `proposal.md`; comportamento exigido em `specs/audio-probe` e `specs/input-validation`.

Fatos que moldam a abordagem:

- O Live aceita nativamente apenas áudio mono ou estéreo em WAV, AIFF, AIFF-C, FLAC e Ogg Vorbis. MP3 é importado com decodificação. Os clicks da biblioteca são MP3 e serão referenciados direto no `.als` (decisão do usuário); se o Live reclamar, a decisão será revista.
- Os clicks de `data/click` têm 384 compassos cada, então a duração depende do BPM: de cerca de 8,5 minutos (180 BPM) a 15,4 minutos (100 BPM); o de 120 BPM tem 768 s. A duração deles define o tamanho de uma música só com click, então precisa ser exata.
- A sonda não deve exigir programas externos (ffmpeg não está instalado e a decisão foi não depender dele).

## Goals / Non-Goals

**Goals:**

- Ler duração, taxa e canais sem alterar o arquivo.
- Transformar problemas de caminho e de áudio em diagnósticos legíveis, todos de uma vez.
- Poder testar a validação sem arquivos de áudio reais, trocando a sonda por uma falsa.

**Non-Goals:**

- Decodificar ou converter áudio, medir volume, procurar arquivos em pastas, usar a biblioteca de clicks.

## Decisions

### Biblioteca `music-metadata` para a sonda

Ela roda em Node puro, lê WAV, AIFF, FLAC, Ogg e MP3 e informa `duration`, `sampleRate`, `numberOfChannels` e, para MP3, `numberOfSamples`. A opção `duration: true` varre o arquivo inteiro quando o cabeçalho não traz a duração, o que se aplica aos MP3 longos. Alternativas: ffprobe (programa externo, não instalado) e leitor próprio de cabeçalho WAV (cobre só um formato).

### Sonda atrás de uma interface

A validação recebe a sonda como dependência. A implementação real usa `music-metadata`; os testes usam uma sonda falsa, o que cobre os cenários de erro sem fabricar arquivos corrompidos.

### Novo pacote `packages/inputs`

Concentra tudo que lê o disco para preparar a setlist (sonda e validação). O `core` continua sem I/O. A função de resolução recebe os pedidos do usuário (nome e o caminho do VS ou do click, nunca os dois) e devolve músicas resolvidas ou diagnósticos. Por ora é uma função direta; ela só vira uma cadeia de resolvedores quando surgir o segundo uso real (a biblioteca de clicks por BPM).

### Todos os problemas de uma vez, nada parcial

A validação percorre todas as músicas e campos, acumula diagnósticos e só devolve músicas resolvidas se não houver nenhum erro. O usuário corrige tudo numa única rodada.

### Mensagens em português com código estável

Cada diagnóstico traz um código (`FILE_NOT_FOUND`, `PATH_IS_DIRECTORY`, `UNSUPPORTED_FORMAT`, `TOO_MANY_CHANNELS`, `EMPTY_FILE`, `CORRUPT_AUDIO`), a música, o campo, o caminho e a mensagem. Códigos servem à interface e aos testes; a mensagem serve ao usuário.

### Caminhos

Os caminhos são usados como o usuário digitou, com resolução para absoluto antes de ler. Espaços e acentos são suportados. A sonda confia no conteúdo e não só na extensão.

## Pontos de extensão (não implementar)

- **Pedido do usuário versus música resolvida:** a função de resolução já separa o que o usuário pediu do que o sistema resolveu. Resolvedores de outras origens poderão entrar nesse ponto sem mexer no planejador.
- **Sonda trocável:** outro leitor de áudio pode substituir o atual sem mudar a validação.
- **Diagnósticos com origem:** o campo de assunto do diagnóstico comporta novos tipos de problema.

## Risks / Trade-offs

- [Varrer um MP3 de 16 minutos custa tempo] → Medido nos testes de integração com os arquivos reais de `data/click`; se pesar, a duração calculada pode ser guardada em cache por caminho e data de modificação.
- [A duração de um MP3 contado por quadros inclui atraso e preenchimento do codificador, e o Live pode reportar um valor ligeiramente diferente] → Diferença da ordem de dezenas de milissegundos em 16 minutos; será conferida no teste manual com o `.als` real, antes de aceitar a decisão de referenciar o MP3 direto.
- [Arquivo com extensão errada] → A leitura se baseia no conteúdo; extensão incompatível não é, por si só, erro.
- [Recusa de áudio com mais de dois canais pode barrar um VS legítimo multicanal] → Comportamento exigido pelo Live; a mensagem explica o motivo.
