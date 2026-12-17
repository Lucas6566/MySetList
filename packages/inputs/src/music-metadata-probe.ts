import { stat } from 'node:fs/promises';
import { createDiagnostic, fail, succeed, type Result } from '@mysetlist/core';
import { parseFile } from 'music-metadata';
import type { AudioInfo, AudioProbe } from './probe.js';

/** Formatos que o Live 12 abre: mono ou estéreo em WAV, AIFF, FLAC, Ogg Vorbis e MP3. */
export const SUPPORTED_FORMATS_LABEL = 'WAV, AIFF, FLAC, Ogg Vorbis e MP3';

/** Subconjunto do que a biblioteca de metadados informa sobre o áudio. */
export interface FormatLike {
  container?: string | undefined;
  codec?: string | undefined;
  duration?: number | undefined;
  sampleRate?: number | undefined;
  numberOfChannels?: number | undefined;
}

/**
 * Decide, a partir do conteúdo já lido, se o arquivo é um áudio aceito.
 * Função pura, para poder testar todos os formatos sem fabricar arquivos.
 */
export function interpretFormat(path: string, format: FormatLike): Result<AudioInfo> {
  const container = format.container;

  if (!isSupported(format)) {
    const found = container === undefined ? '' : ` (formato encontrado: ${container})`;
    return failWith(
      'UNSUPPORTED_FORMAT',
      `O arquivo não é um áudio suportado${found}: ${path}. Formatos aceitos: ${SUPPORTED_FORMATS_LABEL}.`,
      path,
    );
  }

  const { duration, sampleRate, numberOfChannels } = format;
  const missing: string[] = [];
  if (duration === undefined || !Number.isFinite(duration) || duration <= 0) missing.push('a duração');
  if (sampleRate === undefined || sampleRate <= 0) missing.push('a taxa de amostragem');
  if (numberOfChannels === undefined || numberOfChannels <= 0) missing.push('o número de canais');
  if (missing.length > 0) {
    return failWith(
      'CORRUPT_AUDIO',
      `O áudio está corrompido ou incompleto (não foi possível determinar ${missing.join(', ')}): ${path}`,
      path,
    );
  }

  if (numberOfChannels! > 2) {
    return failWith(
      'TOO_MANY_CHANNELS',
      `O áudio tem ${numberOfChannels} canais, mas só mono e estéreo são aceitos: ${path}`,
      path,
    );
  }

  return succeed({
    durationSeconds: duration!,
    sampleRate: sampleRate!,
    channels: numberOfChannels!,
    container: container!,
  });
}

function isSupported({ container, codec }: FormatLike): boolean {
  if (container === undefined) return false;
  if (container === 'WAVE' || container === 'AIFF' || container === 'FLAC') return true;
  if (container.startsWith('Ogg')) return codec === undefined || /vorbis/i.test(codec);
  if (container === 'MPEG') return codec === undefined || /layer 3/i.test(codec);
  return false;
}

function isUnrecognizedTypeError(error: unknown): boolean {
  const name = error instanceof Error ? error.name : '';
  return name === 'UnsupportedFileTypeError' || name === 'CouldNotDetermineFileTypeError';
}

function failWith(code: string, message: string, path: string): Result<never> {
  return fail([createDiagnostic('error', code, message, { path })]);
}

/** Sonda real, baseada na biblioteca `music-metadata`. Só lê o arquivo. */
export function createMusicMetadataProbe(): AudioProbe {
  return {
    async probe(path: string): Promise<Result<AudioInfo>> {
      let size: number;
      try {
        size = (await stat(path)).size;
      } catch (error) {
        const errno = (error as NodeJS.ErrnoException).code;
        if (errno === 'ENOENT' || errno === 'ENOTDIR') {
          return failWith('FILE_NOT_FOUND', `O arquivo não foi encontrado: ${path}`, path);
        }
        return failWith(
          'FILE_NOT_READABLE',
          `Não foi possível acessar o arquivo (${errno ?? 'erro desconhecido'}): ${path}`,
          path,
        );
      }
      if (size === 0) {
        return failWith('EMPTY_FILE', `O arquivo está vazio (0 bytes): ${path}`, path);
      }

      try {
        // `duration: true` varre o arquivo quando o cabeçalho não traz a duração (MP3 longos).
        const metadata = await parseFile(path, { duration: true });
        return interpretFormat(path, metadata.format);
      } catch (error) {
        // A biblioteca lança estes erros para o que não é áudio (PNG, PDF, ZIP...).
        if (isUnrecognizedTypeError(error)) {
          return failWith(
            'UNSUPPORTED_FORMAT',
            `O arquivo não é um áudio suportado: ${path}. Formatos aceitos: ${SUPPORTED_FORMATS_LABEL}.`,
            path,
          );
        }
        const reason = error instanceof Error ? error.message : String(error);
        return failWith('CORRUPT_AUDIO', `Não foi possível ler o áudio (${reason}): ${path}`, path);
      }
    },
  };
}
