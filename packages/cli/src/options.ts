import { parseArgs } from 'node:util';
import { createDiagnostic, fail, succeed, type Result } from '@mysetlist/core';

/** Opções que, quando informadas, prevalecem sobre o que o manifesto diz. */
export interface Overrides {
  readonly base?: string;
  readonly output?: string;
  readonly name?: string;
  readonly trackVs?: string;
  readonly trackClick?: string;
}

export type CliArguments =
  | { readonly command: 'help' }
  | { readonly command: 'generate'; readonly manifestPath: string; readonly overrides: Overrides };

const OPTIONS = {
  help: { type: 'boolean', short: 'h' },
  base: { type: 'string', short: 'b' },
  output: { type: 'string', short: 'o' },
  name: { type: 'string', short: 'n' },
  'track-vs': { type: 'string' },
  'track-click': { type: 'string' },
} as const;

function usageError(message: string): Result<CliArguments> {
  return fail([createDiagnostic('error', 'USAGE_ERROR', message)]);
}

/** Lê a linha de comando (sem `node` e sem o nome do script) com o leitor de argumentos do Node. */
export function parseArguments(argv: readonly string[]): Result<CliArguments> {
  let parsed;
  try {
    parsed = parseArgs({ args: [...argv], options: OPTIONS, allowPositionals: true, strict: true });
  } catch (cause) {
    return usageError(describeParseError(cause));
  }

  const { values, positionals } = parsed;
  if (values.help === true) return succeed({ command: 'help' });
  if (positionals.length === 0) return usageError('Faltou dizer o que fazer. Use: mysetlist generate <manifesto.json>.');

  const [command, manifestPath, ...extra] = positionals;
  if (command !== 'generate') {
    return usageError(`O comando "${command}" não existe. Use "generate".`);
  }
  if (manifestPath === undefined) {
    return usageError('Informe o arquivo do manifesto: mysetlist generate <manifesto.json>.');
  }
  if (extra.length > 0) {
    return usageError(`Há argumentos a mais depois do manifesto: ${extra.join(' ')}`);
  }

  // Como no manifesto, o valor é aparado e um valor em branco não vale como "informado".
  const overrides: { -readonly [K in keyof Overrides]?: string } = {};
  const blank: string[] = [];
  const take = (flag: keyof typeof OPTIONS, key: keyof Overrides) => {
    const raw = values[flag];
    if (typeof raw !== 'string') return;
    if (raw.trim() === '') blank.push(`--${flag}`);
    else overrides[key] = raw.trim();
  };
  take('base', 'base');
  take('output', 'output');
  take('name', 'name');
  take('track-vs', 'trackVs');
  take('track-click', 'trackClick');
  if (blank.length > 0) {
    const names = blank.map((flag) => `"${flag}"`).join(' e ');
    return usageError(
      blank.length === 1 ? `A opção ${names} não pode ficar em branco.` : `As opções ${names} não podem ficar em branco.`,
    );
  }
  return succeed({ command: 'generate', manifestPath, overrides });
}

/** O leitor do Node escreve as mensagens em inglês; aqui as conhecidas viram português. */
function describeParseError(cause: unknown): string {
  const message = cause instanceof Error ? cause.message : String(cause);
  const code = (cause as { code?: string }).code;
  // A mensagem cita a opção como `-o, --output <value>` ou só `--help`; prefere a forma longa.
  const option = /(--[\w-]+)/.exec(message)?.[1] ?? /'(-[^'\s,<]+)/.exec(message)?.[1];
  if (code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' && option !== undefined) {
    return `A opção "${option}" não existe. Use --help para ver as opções.`;
  }
  if (code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE' && option !== undefined) {
    return message.includes('does not take an argument')
      ? `A opção "${option}" não recebe valor.`
      : `A opção "${option}" precisa de um valor.`;
  }
  return `Uso incorreto: ${message}`;
}
