## Context

Depende de `setlist-core-planning` (o plano em segundos) e de `audio-probe-validation` (durações e arquivos já validados). Motivação e escopo em `proposal.md`; comportamento exigido em `specs/ableton-export`.

O formato `.als` não tem documentação pública. O que se sabe vem da inspeção, feita nesta máquina, de arquivos do Live 12.1.1:

**Verificado**

- O `.als` é XML comprimido com gzip; raiz `Ableton` (`MajorVersion="5"`, `Creator="Ableton Live 12.1d1"`).
- Uma track de áudio guarda os clips do Arrangement em `DeviceChain/MainSequencer/Sample/ArrangerAutomation/Events`. Na `FreezeSequencer` existe um caminho igual, que não deve ser usado.
- Um `AudioClip` sem envelopes não usa identificadores de ponteiro. Por isso não é preciso renumerar identificadores nem alterar `NextPointeeId`.
- Num clip sem warp, `CurrentStart` e `CurrentEnd` ficam em beats, enquanto `LoopStart`, `LoopEnd`, `OutMarker` e `HiddenLoopEnd` ficam em segundos. O ganho do clip é `SampleVolume` (linear).
- `OriginalFileSize` é o tamanho do arquivo em bytes. `DefaultDuration` é a duração em amostras e `DefaultSampleRate` a taxa.
- O tempo fixo fica em `Tempo/Manual` na master.
- O roteamento de saída é parte da track (`AudioOutputRouting`) e fica fora do que o exportador injeta.
- Identificadores de clip: nos sets de demonstração do Live 12 o mesmo `Id` de `AudioClip` se repete em tracks diferentes (e coincide com ids de `MidiClip`), ou seja, valem por lista. O exportador usa ids acima do maior já existente no documento, o que é válido nos dois escopos. Os `WarpMarker` de cada clip levam `Id` 0 e 1, como em todo clip do Live.
- Caminhos no `.als`: `RelativePathType="1"` é "relativo à pasta do `.als`" (nos sets do Live 12 aparece como `../../...`; no exemplo do Live 8 aparece com `RelativePathElement` ao lado do projeto). O clip sem warp completo foi copiado de um clip real do Live 12 (`Sample Reference.als`).
- Um `FileRef` com `OriginalFileSize="0"` e `OriginalCrc="0"` existe em arquivos reais do Live 12 (presets); `0` é, portanto, um valor que o Live aceita para "não registrado".

**Valores usados mas ainda não conferidos no Live** (conferir nas tarefas do grupo 6, abrindo o projeto gerado no Live 12)

- `FileRef` de áudio do usuário: `RelativePathType=1`, `RelativePath` com `/` (ex.: `Samples/Imported/01 - Música - VS.wav`), `Path` absoluto com `/`, `Type=1` (o valor do Live 8 para arquivo do usuário; sets do Live 12 só trazem `Type` 0, 2 e outros para conteúdo da biblioteca).
- `OriginalFileSize` com o tamanho real e `OriginalCrc=0`. Se o Live reclamar do `0`, o algoritmo do CRC (16 bits, não decifrado) passa a ser necessário.
- Se um clip que referencia `.mp3` direto abre sem problema, e se o comprimento bate com a decodificação do Live.

## Goals / Non-Goals

**Goals:**

- Gerar um `.als` que abra no Live com as músicas posicionadas em sequência: as que têm VS na track de VS (o click já vem embutido no VS) e as que só têm click na track de Click.
- Manter o projeto-base intacto fora dos clips incluídos.
- Isolar tudo que é específico do Ableton num pacote, deixando o `core` e a sonda sem esse conhecimento.

**Non-Goals:**

- Marcadores e atalhos de teclado (change própria), roteamento de saída, ganho, tempo variável, interface.

## Decisions

### Preencher o projeto-base em vez de construir do zero

O exportador abre o `.als` do usuário e injeta clips nas tracks existentes. Construir do zero exigiria reproduzir centenas de campos e renumerar ponteiros, além de perder o mixer e o roteamento do usuário. O custo é exigir que o base tenha as tracks "VS" e "Click" (nomes configuráveis), com erro claro quando faltam. Não há fallback silencioso para "as duas primeiras tracks", porque escolheria a track errada sem avisar.

### Só projeto-base do Live 12

O exemplo do usuário (`data/ExemploAls/MultiTrack.als`, salvo no Live 8.4.2) usa um esquema diferente: referência de arquivo com `RelativePathElement` e `Name`, tempo como evento de automação em vez de `Tempo/Manual`, clips sem `Id` e destino `AudioOut/Master`. Suportar vários esquemas multiplicaria o trabalho sem benefício, já que o Live 12 abre projetos antigos e os regrava no esquema atual. Por isso a versão é lida do cabeçalho (`MinorVersion` e `Creator`) e qualquer projeto anterior ao Live 12 é recusado com orientação. O mesmo arquivo serve de teste dessa recusa.

Reavaliado quando o usuário informou que esse exemplo abre no Live 12 (e acrescentou os WAVs a `data/ExemploAls/MultiTracks/`): continua recusado como base. O Live 12 abre o arquivo, mas o exportador precisa converter segundos em beats, e o exemplo não permite fazer isso com segurança: o evento de tempo do Live 8 vale `219` e, mesmo assim, cada clip tem `CurrentEnd = 233,42` para um WAV de 233,42 s. Isso só é coerente se o Live 8 gravar o comprimento em segundos ou o tempo em outra escala, e nenhum arquivo disponível confirma qual. Já no Live 12 o tempo (`Tempo/Manual`) e a unidade dos clips (beats) foram conferidos em sets reais, incluindo a regra `CurrentEnd = beats` num clip sem warp. Se o usuário não conseguir salvar um projeto no Live 12, o `DefaultLiveSet.als` do próprio Live 12 (em `Preferences/BaseFiles`), com as duas tracks de áudio renomeadas para "VS" e "Click", é um projeto-base válido. Ao renomear à mão, preencha **`UserName` e `EffectiveName`**: nos arquivos salvos pelo Live (ex.: projetos Live 11 do usuário) uma track renomeada tem os dois campos iguais, e o original do `DefaultLiveSet` traz `EffectiveName="3-Audio"` com `UserName` vazio. O primeiro base derivado mudou só o `EffectiveName` (corrigido em 17/12/2026), o que provavelmente faz o Live mostrar o nome automático ao abrir. O exportador casa a track pelo `UserName` e só usa o `EffectiveName` quando aquele está vazio.

### Manipulação estruturada do XML, não de texto

O base é lido como árvore XML, as tracks são localizadas pelo nome e o caminho exato do `Events` da `MainSequencer` é usado. Substituição de texto seria frágil diante dos dois caminhos `Sample/ArrangerAutomation/Events` por track. A garantia de preservação vem de teste de ida e volta (ler e escrever sem clips deve gerar conteúdo equivalente) e de comparação do projeto gerado com o base, ignorando os clips.

### Tempo: segundos para beats pelo tempo do base

`beats = segundos × tempo ÷ 60`, com o tempo lido de `Tempo/Manual`. Com tempo automatizado a conta deixa de valer, então a exportação falha explicitamente. Os clips ficam sem warp (`IsWarped` falso); caso contrário o Live esticaria o áudio quando o tempo mudasse.

### Montagem do clip

`CurrentStart` e `CurrentEnd` em beats; marcadores de loop em segundos; `LoopOn` falso; `DefaultDuration` e `DefaultSampleRate` vindos da sonda; `OriginalFileSize` do arquivo. Os campos restantes seguem o padrão observado em clips reais do Live, sem envelopes. A cópia do campo `WarpMarkers` segue o padrão visto nos clips sem warp.

### Cópia dos áudios

Cópia bit a bit para `Samples/Imported/` dentro da pasta do projeto, com nome `NN - <música> - VS|Click.<ext>`, em que `NN` é a posição da música. O nome da música é saneado para o Windows. O mesmo arquivo de origem usado em várias músicas é copiado uma só vez e referenciado por todas, o que evita multiplicar clicks de 14 MB. A referência é relativa ao projeto, de modo que mover a pasta não quebra o projeto.

### Contrato de exportador no `core`

A interface do exportador fica no `core`, recebendo o plano e opções e devolvendo o resultado e diagnósticos. O exportador Ableton a implementa; o do Reaper fará o mesmo depois.

### Estrutura de saída

```
<destino>/<Nome> Project/
  <Nome>.als
  Samples/Imported/01 - Música - VS.wav
  Samples/Imported/01 - Música - Click.mp3
```

A pasta de destino nunca é sobrescrita: se já existir um projeto gerado, a exportação falha.

## Pontos de extensão (não implementar)

- **Saída e ganho:** o plano já os carrega como opcionais. O exportador hoje os ignora, o que mantém o roteamento do base; escrevê-los depois é local ao pacote.
- **Marcadores:** o plano já traz um marcador por música; o exportador não os escreve nesta change.
- **Outro DAW:** a interface de exportador e o plano neutro permitem um segundo pacote irmão, sem tocar neste.

## Risks / Trade-offs

- [O Live pode rejeitar ou reparar um `.als` gerado à mão] → A tarefa de verificação no Live é o primeiro passo, antes de refinar o resto; o `.als` real do usuário serve de referência.
- [`OriginalCrc` errado pode gerar aviso] → Testar abrindo com o valor decidido; se for ignorado, usar um valor neutro.
- [Referenciar MP3 direto: o Live decodifica na importação e o comprimento pode diferir em milissegundos] → Aceito por decisão do usuário; conferir no teste manual e, se necessário, converter para WAV numa change posterior.
- [Biblioteca de XML pode alterar formatação, como `<Events />` virar `<Events/>`] → Equivalente em XML; o teste de ida e volta compara estrutura, não texto.
- [Base com clips ou tempo automatizado] → Erro explícito em vez de resultado errado.

## Biblioteca de XML (decidido na tarefa 1.2)

`@xmldom/xmldom` (árvore DOM) em vez de `fast-xml-parser` (modo `preserveOrder`). O teste de ida e volta (ler e escrever) foi feito com três arquivos reais: o `DefaultLiveSet.als` do Live 12 (0,2 MB), o exemplo do Live 8 (0,3 MB) e um set de demonstração do Live 12 de 27 MB. As duas bibliotecas mantêm a declaração XML e a estrutura; a única diferença para o texto original é o estilo de aspas (`Value='{"a": 1}'` vira `Value="{&quot;a&quot;: 1}"`), que é o mesmo XML. Tempo no arquivo de 27 MB: xmldom 1,9 s para ler e 2,1 s para escrever; fast-xml-parser 1,5 s e 1,8 s, irrelevante para um base de algumas centenas de KB. O desempate foi a ergonomia: o DOM permite achar a track pelo nome, descer até o `Events` e inserir o clip, enquanto o `preserveOrder` entrega vetores de objetos difíceis de navegar e converte valores se não forem desligados `parseTagValue`/`parseAttributeValue`. A igualdade usada nos testes é estrutural (`canonicalXml`), nunca textual.

## Open Questions

- Nenhuma em aberto no código. As conferências no Live (grupo 6) dependem de o usuário abrir o projeto gerado.
