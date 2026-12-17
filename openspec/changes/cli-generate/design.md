## Context

Depende de `setlist-core-planning`, `audio-probe-validation` e `ableton-als-export`. Motivação e escopo em `proposal.md`; comportamento exigido em `specs/cli-generate`.

O usuário informa caminhos de arquivo digitados. A interface React virá depois e deve reutilizar a mesma lógica, assim como qualquer outro cliente futuro.

## Goals / Non-Goals

**Goals:**

- Um caso de uso único de geração, que a linha de comando apenas chama.
- Saída de erros clara e completa, em português.
- Poucas dependências.

**Non-Goals:**

- Interface gráfica, modo interativo, persistência de configurações, biblioteca de clicks, outros DAWs.

## Decisions

### Caso de uso em um pacote próprio (`engine`)

O fluxo (validar, planejar, exportar) mora em `packages/engine` e recebe suas dependências por parâmetro: a sonda de áudio e o exportador. A linha de comando monta essas dependências e chama o caso de uso. Assim a interface React, ou qualquer outro cliente, chama exatamente a mesma função. Alternativa: colocar o fluxo dentro do CLI, o que obrigaria a reescrevê-lo para a interface.

### O exportador entra por injeção, sem registro

O caso de uso recebe o exportador como dependência. Hoje só existe o do Ableton, então não há registro de exportadores nem opção `--target`; quando o do Reaper existir, o ponto de escolha estará pronto.

### Manifesto JSON

```json
{
  "base": "base.als",
  "output": "saida",
  "tracks": { "vs": "VS", "click": "Click" },
  "songs": [
    { "name": "Música 1", "vs": "vs/musica1.wav" },
    { "name": "Música 2", "click": "click/120.mp3" }
  ]
}
```

Caminhos relativos são resolvidos a partir da pasta do manifesto. `tracks` é opcional (padrão "VS" e "Click"). As mesmas informações podem ser dadas por opções do comando, que prevalecem sobre o manifesto. Alternativa: pedir cada caminho como argumento posicional, que escala mal para várias músicas.

### Leitura de argumentos com o que o Node já oferece

O Node traz um leitor de argumentos próprio (`util.parseArgs`), então não há dependência extra para um comando só.

### Códigos de saída e fluxo de erro

Zero para sucesso; um para problemas que o usuário pode corrigir (manifesto, arquivos, projeto-base, destino existente); dois para falha inesperada. Os diagnósticos de todas as etapas são acumulados e impressos juntos, agrupados por música, antes de sair.

### Sem sobrescrever

Rodar duas vezes com o mesmo destino falha na segunda, porque o exportador não sobrescreve. A mensagem sugere escolher outra pasta ou remover a anterior.

## Pontos de extensão (não implementar)

- **Fonte dos pedidos:** o manifesto é só uma forma de produzir os pedidos de música; outras fontes (interface, busca) entrariam no mesmo caso de uso sem mudá-lo.
- **Relatório estruturado:** o caso de uso devolve diagnósticos como dados, e a formatação em texto fica no CLI, o que permite outros formatos de saída depois.
- **Progresso:** o caso de uso aceita um observador de eventos opcional; hoje o CLI imprime linhas simples.

## Risks / Trade-offs

- [Manifesto com muitos caminhos é trabalhoso de escrever] → É uma etapa de validação do motor; a interface vem na change seguinte.
- [Mistura de caminhos relativos e absolutos no Windows] → Resolução sempre a partir da pasta do manifesto, com testes de caminhos com espaços e acentos.
- [Cópia de arquivos grandes sem retorno visual] → Linhas de progresso por arquivo copiado.
