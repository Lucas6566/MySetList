## 1. Pacote e contrato

- [x] 1.1 Adicionar ao `core` a interface de exportador (recebe o plano e as opções; devolve o resultado e diagnósticos)
- [x] 1.2 Criar `packages/exporter-ableton` e escolher a biblioteca de XML por um teste de ida e volta (ler, escrever e comparar a estrutura)
- [x] 1.3 Criar um projeto-base mínimo de teste, escrito à mão, com duas tracks de áudio ("VS" e "Click") e tempo de 120 BPM

## 2. Leitura do projeto-base

- [x] 2.1 Descomprimir e ler o `.als`, validando a raiz do Ableton, recusando arquivo inválido e projeto salvo antes do Live 12 (versão lida do cabeçalho)
- [x] 2.2 Ler o tempo fixo e falhar quando houver automação de tempo
- [x] 2.3 Localizar as tracks de áudio pelo nome configurado, listar as existentes quando faltar uma e falhar quando a track já tiver clips
- [x] 2.4 Testes: base válido, arquivo que não é `.als`, projeto do Live 8 (usar `data/ExemploAls/MultiTrack.als`), track ausente, track com clips, tempo automatizado

## 3. Construção dos clips

- [x] 3.1 Converter segundos em beats com o tempo do base
- [x] 3.2 Montar o clip sem warp (início e fim em beats, marcadores de loop em segundos, duração e taxa da sonda, tamanho do arquivo, referência relativa)
- [x] 3.3 Injetar os clips no `Events` da `MainSequencer` da track correta
- [x] 3.4 Testes: 200 s a 120 BPM começa no beat 400, 180 s ocupa 360 beats, música com VS só na track de VS, música só com click só na track de Click

## 4. Cópia dos áudios

- [x] 4.1 Copiar bit a bit para `Samples/Imported/` com nome `NN - <música> - VS|Click`, saneado para o Windows
- [x] 4.2 Copiar uma só vez o arquivo de origem repetido e garantir nomes únicos para arquivos homônimos
- [x] 4.3 Testes: conteúdo idêntico (hash), nomes únicos, arquivo repetido, nome com caracteres inválidos

## 5. Escrita do projeto

- [x] 5.1 Escrever `<Nome>.als` comprimido (UTF-8, cabeçalho do base preservado) na estrutura de pastas do design
- [x] 5.2 Recusar destino que já contém um projeto gerado, sem alterar nada
- [x] 5.3 Testes: preservação (projeto gerado equivalente ao base, ignorando os clips), destino existente, XML bem formado

## 6. Verificação no Live (depende do `.als` real do usuário)

- [ ] 6.1 Receber o `.als` real capturado pelo usuário, guardá-lo como referência em `fixtures/` e registrar no `design.md` os valores de `FileRef`, `OriginalCrc` e identificadores
- [ ] 6.2 Ajustar a montagem do clip aos valores reais
- [ ] 6.3 Gerar um projeto com uma música com VS, uma só com click e outra com VS, e abri-lo no Live: as três em sequência, VS na track de VS e click na track de Click, sem aviso de arquivo ausente
- [ ] 6.4 Mover a pasta do projeto para outro lugar e abrir de novo, confirmando que nenhum arquivo fica ausente
- [ ] 6.5 Conferir com um click MP3 de `data/click` que o clip abre e que o comprimento confere

## 7. Revisão

- [ ] 7.1 Executar o code-review (`/code-review`) sobre o código desta change e corrigir os problemas encontrados
