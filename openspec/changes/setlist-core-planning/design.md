## Context

Projeto novo, sem código. Esta change cria o primeiro pacote do monorepo e é a base de todas as outras. Motivação e escopo em `proposal.md`; comportamento exigido em `specs/setlist-planning` e `specs/project-plan`.

Restrições que moldam a abordagem:

- O objetivo de longo prazo inclui exportar para Ableton (`.als`) e para Reaper (`.rpp`). Os dois não compartilham unidade de tempo (beats no Ableton, segundos no Reaper) nem formato de arquivo.
- O planejamento tem de ser testável sem disco, sem áudio e sem DAW.
- As durações vêm de uma sonda de áudio que só existe na change seguinte. Aqui elas entram prontas como dado.

## Goals / Non-Goals

**Goals:**

- Um `core` puro (sem `fs`, sem leitura de áudio, sem nada de DAW) que transforma uma setlist com durações em um plano em segundos.
- Resultado determinístico e fácil de testar com exemplos pequenos.
- Um tipo de diagnóstico compartilhável com as próximas changes, para que erros cheguem ao usuário de forma uniforme.

**Non-Goals:**

- Ler arquivos, medir duração, validar caminhos, converter para beats, gerar qualquer formato de projeto, CLI ou interface.

## Decisions

### Monorepo com npm workspaces, TypeScript estrito, ESM, Vitest

`packages/*` como workspaces do npm (já instalado, sem ferramenta extra). TypeScript com `strict` ligado, módulos ES. Vitest para os testes. Alternativas: pnpm ou Turborepo, que trazem ganho de velocidade só quando há muitos pacotes; adiam-se até haver necessidade real.

### `core` não faz I/O: a duração entra como dado

A música chega ao planejador já com o seu único áudio, um `vs` ou um `click` (nunca os dois, e o VS já traz o click embutido), com caminho e duração em segundos. O tipo da música é uma união que torna impossível representar "sem áudio" ou "com os dois"; a validação de entrada externa devolve diagnósticos para esses casos. Quem mede a duração é outra change. Alternativa: o `core` chamar a sonda. Foi descartada porque quebra a testabilidade e acopla o domínio ao disco.

### Tempo em segundos (número de ponto flutuante)

O plano usa segundos. O exportador do Ableton converte para beats com `beats = segundos × bpm / 60`; o do Reaper usa os segundos como estão. Alternativas: beats (amarra o domínio ao Ableton) ou contagem inteira de amostras (exige uma taxa comum que as músicas não têm). O erro acumulado em dezenas de músicas é desprezível frente a uma amostra.

### Setlist imutável

Cada operação devolve uma nova setlist. Isso dá previsibilidade, facilita a interface React e mantém o planejamento determinístico. Alternativa: objeto mutável, descartada por tornar a ordem um efeito colateral.

### Identidade da música vem de fora

Cada música tem um `id` fornecido por quem a cria, separado do nome. O `core` não gera valores aleatórios, o que preserva o determinismo, e dois itens com o mesmo nome continuam distintos.

### Diagnósticos em vez de exceções para entradas inválidas

O planejador devolve um resultado com uma lista de diagnósticos (`code`, `severity`, `message` em pt-BR, `subject`). Setlist vazia e duração inválida produzem erros nessa lista, e o planejamento reporta todos os problemas de uma vez. O `code` é estável para a UI e os testes; a mensagem já sai em português para o usuário. Alternativa: lançar exceção no primeiro erro, que obrigaria o usuário a corrigir um problema por tentativa.

### Plano com tracks de papel fixo, clips e marcadores

O plano tem duas tracks (`vs` e `click`), clips com início e comprimento em segundos, e um marcador por música. Cada música gera um único clip: na track de VS quando tem VS, na de Click quando só tem click. `gain` (em dB) e `output` são opcionais por clip e por track; ausente significa "manter o projeto-base". `output` começa com uma única forma (par estéreo) e é um tipo aberto a novas formas.

## Pontos de extensão (não implementar)

Nada desta seção vira tarefa. Ela só registra o que a estrutura acima precisa continuar permitindo.

- **O que a música é hoje:** a `Song` desta change já está resolvida (arquivos e durações conhecidos). No futuro, o que o usuário pede (um caminho, um BPM, um nome) passará por uma cadeia de resolvedores antes de chegar ao planejador. Por isso o planejador só lê a `Song` resolvida e nunca faz busca.
- **Origem dos fatos:** durações e BPM são tratados como dados de entrada, o que permite, depois, anotar de onde cada fato veio.
- **Diagnósticos:** o tipo comporta novas severidades e novos códigos sem mudar quem consome.
- **Saída e ganho opcionais:** permitem acrescentar roteamento L/R separado e normalização sem alterar o formato do plano.
- **Planejador puro:** pode ser chamado por CLI, interface ou qualquer outro cliente, sem mudança.

## Risks / Trade-offs

- [Segundos em ponto flutuante acumulam erro] → Erro da ordem de 1e-12 s em dezenas de músicas; testes comparam com tolerância e o exportador arredonda ao converter.
- [Abstração antecipada] → Só entram os tipos que o planejamento atual usa; formas novas de saída e de resolução ficam para quando houver o segundo uso real.
- [Mensagens em pt-BR dentro do `core`] → Aceito porque o usuário-alvo é brasileiro; o `code` estável permite trocar a mensagem depois sem tocar na lógica.
