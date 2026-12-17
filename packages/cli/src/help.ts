/** Exemplo de manifesto, mostrado na ajuda e usado na documentação. */
export const EXAMPLE_MANIFEST = `{
  "base": "base.als",
  "output": "saida",
  "name": "Culto de Domingo",
  "tracks": { "vs": "VS", "click": "Click" },
  "songs": [
    { "name": "Música 1", "vs": "vs/musica1.wav" },
    { "name": "Música 2", "click": "click/120.mp3" }
  ]
}`;

export const USAGE = `MySetlist: gera um projeto do Ableton Live 12 a partir de uma setlist.

Uso:
  mysetlist generate <manifesto.json> [opções]

Opções (prevalecem sobre o manifesto):
  -b, --base <arquivo.als>   projeto-base salvo no Live 12, com as tracks de VS e de Click vazias
  -o, --output <pasta>       pasta onde o projeto será criado
  -n, --name <nome>          nome do projeto (padrão: o nome do manifesto ou do arquivo)
      --track-vs <nome>      nome da track de VS no projeto-base (padrão: "VS")
      --track-click <nome>   nome da track de Click no projeto-base (padrão: "Click")
  -h, --help                 mostra esta ajuda

Manifesto (JSON). Caminhos relativos valem a partir da pasta do manifesto.
Cada música tem "name" e apenas um áudio: "vs" (o VS já traz o click) ou "click".
As músicas tocam na ordem da lista, uma logo após a outra.

${EXAMPLE_MANIFEST}

Códigos de saída: 0 sucesso; 1 problema que você pode corrigir; 2 erro inesperado.
`;
