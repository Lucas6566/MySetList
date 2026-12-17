## 1. Caso de uso (`engine`)

- [x] 1.1 Criar `packages/engine` (`@mysetlist/engine`) dependendo de `core`, `inputs` e do contrato de exportador
- [x] 1.2 Implementar o caso de uso de geração: resolver e validar as músicas, planejar, exportar, acumulando diagnósticos de todas as etapas
- [x] 1.3 Aceitar a sonda e o exportador por injeção e um observador de progresso opcional
- [x] 1.4 Testes com sonda e exportador falsos: sucesso, erros acumulados, nada exportado quando há erro

## 2. Manifesto

- [x] 2.1 Definir e validar o formato do manifesto (base, saída, tracks opcionais, músicas), informando o campo inválido
- [x] 2.2 Resolver caminhos relativos a partir da pasta do manifesto
- [x] 2.3 Testes: JSON malformado, música sem VS nem click, música com VS e click, setlist vazia, caminhos relativos, caminhos com espaços e acentos

## 3. Comando de linha

- [x] 3.1 Criar `packages/cli` com o comando `generate`, leitura de opções com `util.parseArgs` e opção de ajuda com exemplo de manifesto
- [x] 3.2 Formatar e imprimir os diagnósticos em português, agrupados por música, e o resumo final (caminho do `.als` e início de cada música em minutos e segundos)
- [x] 3.3 Implementar os códigos de saída (0, 1 e 2) e as linhas de progresso da cópia de arquivos
- [x] 3.4 Opções do comando prevalecem sobre o manifesto

## 4. Verificação ponta a ponta

- [x] 4.1 Teste que executa o comando com áudios WAV gerados e o projeto-base mínimo: sucesso, vários erros, destino já existente
- [x] 4.2 Escrever um `README.md` curto com instalação, uso e um manifesto de exemplo
- [ ] 4.3 Rodar o comando com duas músicas reais e abrir o resultado no Live (depende da tarefa 6 de `ableton-als-export`)

## 5. Revisão

- [x] 5.1 Executar o code-review (`/code-review`) sobre o código desta change e corrigir os problemas encontrados
