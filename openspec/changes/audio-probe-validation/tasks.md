## 1. Pacote `inputs`

- [x] 1.1 Criar `packages/inputs` (`@mysetlist/inputs`) com `package.json`, `tsconfig` e dependências em `@mysetlist/core` e `music-metadata`
- [x] 1.2 Definir a interface da sonda de áudio e o tipo do resultado (duração em segundos, taxa, canais, contêiner)

## 2. Sonda de áudio

- [x] 2.1 Implementar a sonda com `music-metadata`, usando a varredura completa quando o cabeçalho não traz a duração
- [x] 2.2 Recusar formato não suportado, mais de dois canais, arquivo vazio e áudio corrompido, com os códigos de erro definidos no design
- [x] 2.3 Escrever testes com WAV gerado em memória (estéreo 44100 Hz, seis canais, arquivo vazio, cabeçalho truncado, arquivo de texto)
- [x] 2.4 Escrever teste de integração com um MP3 real de `data/click` conferindo a duração (768 s para o de 120 BPM, inclusive sem o cabeçalho Xing) e que o arquivo não foi modificado

## 3. Validação de caminhos

- [x] 3.1 Conferir existência, tipo (arquivo e não pasta) e leitura de cada caminho, gerando diagnósticos com música, campo, caminho e mensagem em português
- [x] 3.2 Escrever testes para caminho inexistente, pasta no lugar de arquivo e caminho com espaços e acentos

## 4. Resolução da setlist

- [x] 4.1 Implementar a função que recebe os pedidos (nome e VS ou click) e a sonda e percorre todas as músicas acumulando diagnósticos
- [x] 4.2 Devolver as músicas resolvidas (caminho e duração) na ordem informada somente quando não houver erros
- [x] 4.3 Escrever testes com sonda falsa: três erros em três músicas, música sem áudio ou com VS e click, setlist válida, ordem preservada e nenhum resultado parcial com erro

## 5. Publicação da API

- [x] 5.1 Exportar a API pública em `src/index.ts` e confirmar que o `core` não ganhou dependência de disco

## 6. Revisão

- [x] 6.1 Executar o code-review (`/code-review`) sobre o código desta change e corrigir os problemas encontrados
