import { access, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve } from 'node:path';
import { createDiagnostic, fail, succeed, type Result } from '@mysetlist/core';

/**
 * Confere se o caminho informado existe, é um arquivo (e não uma pasta) e pode ser lido.
 * Devolve o caminho absoluto. Os diagnósticos citam o caminho como o usuário digitou;
 * quem chama acrescenta música e campo.
 */
export async function checkReadableFile(typedPath: string): Promise<Result<string>> {
  const absolute = resolve(typedPath);
  const problem = (code: string, message: string): Result<string> =>
    fail([createDiagnostic('error', code, message, { path: typedPath })]);

  let info;
  try {
    info = await stat(absolute);
  } catch (error) {
    const errno = (error as NodeJS.ErrnoException).code;
    if (errno === 'ENOENT' || errno === 'ENOTDIR') {
      return problem('FILE_NOT_FOUND', `O arquivo não foi encontrado: ${typedPath}`);
    }
    return problem('FILE_NOT_READABLE', `Não foi possível acessar o arquivo (${errno ?? 'erro desconhecido'}): ${typedPath}`);
  }

  if (info.isDirectory()) {
    return problem('PATH_IS_DIRECTORY', `O caminho aponta para uma pasta, e não para um arquivo: ${typedPath}`);
  }
  if (!info.isFile()) {
    return problem('PATH_NOT_A_FILE', `O caminho não é um arquivo comum: ${typedPath}`);
  }

  try {
    await access(absolute, constants.R_OK);
  } catch {
    return problem('FILE_NOT_READABLE', `Sem permissão para ler o arquivo: ${typedPath}`);
  }

  return succeed(absolute);
}
