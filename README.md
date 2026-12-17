# MySetlist

Gera o projeto de uma setlist para o **Ableton Live 12** sem abrir o Live: você diz quais músicas tocam, em que ordem e de onde vem o áudio de cada uma, e o MySetlist monta o arquivo `.als` com tudo posicionado.

> **Estado atual:** o arquivo gerado ainda não foi conferido abrindo-o no Live 12. Veja "Limitações".

## Instalação

Precisa do Node.js (testado com a versão 24).

```
npm install
npm run build
```

Depois, na pasta do projeto, o comando é `npx mysetlist`.

## Uso

```
npx mysetlist generate setlist.json
npx mysetlist --help
```

O comando confere todas as músicas e o projeto-base antes de escrever qualquer coisa. Se algo estiver errado, mostra **todos** os problemas de uma vez, agrupados por música, e não gera nada.

### Manifesto (`setlist.json`)

```json
{
  "base": "base.als",
  "output": "saida",
  "name": "Culto de Domingo",
  "tracks": { "vs": "VS", "click": "Click" },
  "songs": [
    { "name": "Música 1", "vs": "vs/musica1.wav" },
    { "name": "Música 2", "click": "click/120.mp3" }
  ]
}
```

| Campo | Obrigatório | O que é |
| --- | --- | --- |
| `base` | sim (ou `--base`) | Projeto-base salvo no Live 12, com as tracks de áudio de VS e de Click vazias. |
| `output` | sim (ou `--output`) | Pasta onde o projeto será criado. |
| `name` | não | Nome do projeto. Se faltar, vale o nome do arquivo do manifesto. |
| `tracks` | não | Nomes das tracks no projeto-base. Padrão: `VS` e `Click`. |
| `songs` | sim | Músicas, na ordem em que tocam. |

Cada música tem um `name` e **um único áudio**: `vs` (o VS, que já traz o click embutido) ou `click` (só o click). Nunca os dois.

- Caminhos relativos do manifesto valem a partir da **pasta do manifesto**; caminhos digitados nas opções valem a partir da pasta onde você rodou o comando.
- Espaços e acentos nos caminhos funcionam.
- As opções `--base`, `--output`, `--name`, `--track-vs` e `--track-click` prevalecem sobre o manifesto.

### O que é gerado

```
<output>/<Nome> Project/
  <Nome>.als
  Samples/Imported/
    01 - Música 1 - VS.wav
    02 - Música 2 - Click.mp3
```

- Músicas com VS vão para a track de VS; músicas só com click, para a track de Click.
- As músicas ficam uma logo após a outra, sem encaixe em compassos, e os clipes ficam sem warp.
- Os áudios são **copiados** para dentro do projeto, que pode ser movido de pasta.
- Nada é sobrescrito: se a pasta do projeto já existir e tiver conteúdo, o comando para com um erro.

### Códigos de saída

| Código | Significado |
| --- | --- |
| 0 | Projeto gerado. |
| 1 | Há algo que você pode corrigir: uso do comando, manifesto, arquivos de áudio, projeto-base ou destino que já existe. |
| 2 | Erro inesperado. |

## Limitações

- **Só Live 12.** O projeto-base precisa ter sido salvo no Live 12; versões anteriores são recusadas.
- **Tempo fixo.** O projeto-base não pode ter automação de tempo.
- **Mesma saída para VS e click.** Os dois usam o mesmo par estéreo; roteamento separado por canal não existe ainda.
- **Não validado no Live.** A estrutura do `.als` foi conferida contra arquivos reais do Live 12, mas a abertura do projeto gerado no Live ainda precisa ser testada; se o Live reclamar de arquivos ausentes, é por aí que se começa a investigar.

## Desenvolvimento

```
npm test            # testes (Vitest)
npm run typecheck   # TypeScript, todos os pacotes
npm run build       # compila os pacotes na ordem certa
```

Pacotes em `packages/`: `core` (modelo e plano, sem acesso a arquivos), `inputs` (resolução e sonda de áudio), `exporter-ableton` (gera o `.als`), `engine` (caso de uso de geração) e `cli` (o comando).
