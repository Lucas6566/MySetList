## 1. Estrutura do monorepo

- [x] 1.1 Criar `package.json` raiz com workspaces `packages/*` e `tsconfig` base (strict, ESM)
- [x] 1.2 Criar o pacote `packages/core` (`@mysetlist/core`) com `package.json`, `tsconfig` e `src/index.ts`
- [x] 1.3 Configurar o Vitest, com script `test` na raiz e no pacote, e criar `.gitignore` (`node_modules`, `dist`)

## 2. Diagnósticos

- [x] 2.1 Definir o tipo de diagnóstico (código estável, severidade, mensagem em pt-BR, assunto) e um helper para acumulá-los

## 3. Modelo da setlist

- [x] 3.1 Definir os tipos de música (id, nome e um único áudio: VS ou click) e de referência de áudio (caminho e duração em segundos)
- [x] 3.2 Implementar a setlist imutável: adicionar ao final, remover e mover de posição, com erro para música inexistente
- [x] 3.3 Implementar a validação de música (nome presente, exatamente um áudio: nem nenhum, nem os dois) retornando diagnósticos
- [x] 3.4 Escrever os testes dos cenários de "Setlist é uma lista ordenada" e "Cada música tem VS ou click, nunca os dois"

## 4. Planejador sequencial

- [x] 4.1 Validar a entrada do planejamento (setlist vazia, duração não finita ou menor ou igual a zero) acumulando todos os diagnósticos
- [x] 4.2 Calcular início e duração de cada música (uma após a outra; a duração é a do áudio da música, VS ou click)
- [x] 4.3 Escrever os testes dos cenários de sequência, duração, determinismo e entradas inválidas

## 5. Plano de projeto

- [x] 5.1 Definir os tipos do plano (tracks `vs` e `click`, clips, marcadores, ganho em dB e saída opcionais)
- [x] 5.2 Montar o plano a partir do planejamento (um clip por música, na track de VS ou de Click; um marcador por música; ordem da setlist)
- [x] 5.3 Escrever os testes dos cenários de `project-plan` (música só com click entre duas com VS, marcadores, sem ganho e saída, ganho só no clip informado)
- [x] 5.4 Exportar a API pública em `src/index.ts` e conferir que o pacote não importa `fs` nem nada específico de DAW

## 6. Revisão

- [x] 6.1 Executar o code-review (`/code-review`) sobre o código desta change e corrigir os problemas encontrados
