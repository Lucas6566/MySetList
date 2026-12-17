import { basename, dirname, extname, resolve } from 'node:path';
import { DiagnosticCollector, fail, succeed, type Result } from '@mysetlist/core';

/** Música do manifesto, com os caminhos já resolvidos (absolutos). */
export interface ManifestSong {
  readonly name: string;
  readonly vs?: string;
  readonly click?: string;
}

/** O que o manifesto informou. `base` e `output` podem faltar se vierem por opção do comando. */
export interface Manifest {
  readonly base?: string;
  readonly output?: string;
  /** Nome do projeto gerado; padrão: o nome do arquivo do manifesto. */
  readonly name: string;
  readonly tracks: { readonly vs?: string; readonly click?: string };
  readonly songs: readonly ManifestSong[];
}

const TOP_LEVEL_FIELDS = new Set(['base', 'output', 'name', 'tracks', 'songs']);
const TRACK_FIELDS = new Set(['vs', 'click']);
const SONG_FIELDS = new Set(['name', 'vs', 'click']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Lê e valida o texto do manifesto. Caminhos relativos valem a partir da pasta do manifesto.
 * Só confere a forma (tipos e campos); as regras das músicas ("VS ou click, nunca os dois") e a
 * existência dos arquivos são conferidas depois, pelo motor.
 */
export function parseManifest(text: string, manifestPath: string): Result<Manifest> {
  const diagnostics = new DiagnosticCollector();
  const where = { path: manifestPath };
  const folder = dirname(resolve(manifestPath));

  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^﻿/, ''));
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    diagnostics.error('MANIFEST_INVALID_JSON', `O manifesto não é um JSON válido (${reason}): ${manifestPath}`, where);
    return fail(diagnostics.toArray());
  }
  if (!isRecord(data)) {
    diagnostics.error('MANIFEST_INVALID_JSON', `O manifesto precisa ser um objeto JSON, com "songs" e demais campos: ${manifestPath}`, where);
    return fail(diagnostics.toArray());
  }

  warnUnknownFields(diagnostics, data, TOP_LEVEL_FIELDS, '', where);

  const asText = (value: unknown, field: string): string | undefined => {
    if (value === undefined) return undefined;
    if (typeof value !== 'string') {
      diagnostics.error('MANIFEST_INVALID_FIELD', `O campo "${field}" do manifesto precisa ser um texto.`, where);
      return undefined;
    }
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  };
  const path = (value: unknown, field: string): string | undefined => {
    const given = asText(value, field);
    return given === undefined ? undefined : resolve(folder, given);
  };

  const base = path(data['base'], 'base');
  const output = path(data['output'], 'output');
  const name = asText(data['name'], 'name') ?? basename(manifestPath, extname(manifestPath));

  const tracks: { vs?: string; click?: string } = {};
  const rawTracks = data['tracks'];
  if (rawTracks !== undefined) {
    if (!isRecord(rawTracks)) {
      diagnostics.error('MANIFEST_INVALID_FIELD', 'O campo "tracks" do manifesto precisa ser um objeto, como { "vs": "VS", "click": "Click" }.', where);
    } else {
      warnUnknownFields(diagnostics, rawTracks, TRACK_FIELDS, 'tracks.', where);
      const vs = asText(rawTracks['vs'], 'tracks.vs');
      const click = asText(rawTracks['click'], 'tracks.click');
      if (vs !== undefined) tracks.vs = vs;
      if (click !== undefined) tracks.click = click;
    }
  }

  const songs: ManifestSong[] = [];
  const rawSongs = data['songs'];
  if (rawSongs === undefined) {
    diagnostics.error('MANIFEST_FIELD_MISSING', 'O manifesto não tem o campo "songs" (a lista de músicas).', where);
  } else if (!Array.isArray(rawSongs)) {
    diagnostics.error('MANIFEST_INVALID_FIELD', 'O campo "songs" do manifesto precisa ser uma lista de músicas.', where);
  } else if (rawSongs.length === 0) {
    diagnostics.error('MANIFEST_EMPTY_SETLIST', 'A setlist está vazia: o manifesto precisa de ao menos uma música em "songs".', where);
  } else {
    rawSongs.forEach((raw, index) => {
      const label = `songs[${index}]`;
      if (!isRecord(raw)) {
        diagnostics.error('MANIFEST_INVALID_FIELD', `O item "${label}" do manifesto precisa ser um objeto com "name" e "vs" ou "click".`, where);
        return;
      }
      warnUnknownFields(diagnostics, raw, SONG_FIELDS, `${label}.`, where);
      const songName = asText(raw['name'], `${label}.name`);
      if (songName === undefined && raw['name'] === undefined) {
        diagnostics.error('MANIFEST_FIELD_MISSING', `A música "${label}" do manifesto não tem o campo "name".`, where);
      } else if (songName === undefined && typeof raw['name'] === 'string') {
        diagnostics.error('MANIFEST_FIELD_MISSING', `O campo "${label}.name" do manifesto está em branco.`, where);
      }
      const vs = path(raw['vs'], `${label}.vs`);
      const click = path(raw['click'], `${label}.click`);
      if (songName === undefined) return;
      songs.push({ name: songName, ...(vs === undefined ? {} : { vs }), ...(click === undefined ? {} : { click }) });
    });
  }

  if (diagnostics.hasErrors) return fail(diagnostics.toArray());
  return succeed(
    { ...(base === undefined ? {} : { base }), ...(output === undefined ? {} : { output }), name, tracks, songs },
    diagnostics.toArray(),
  );
}

/** Um campo digitado errado (ex.: "clic") não pode passar em silêncio. */
function warnUnknownFields(
  diagnostics: DiagnosticCollector,
  record: Record<string, unknown>,
  known: ReadonlySet<string>,
  prefix: string,
  where: { path: string },
): void {
  for (const key of Object.keys(record)) {
    if (!known.has(key)) {
      diagnostics.warning('MANIFEST_UNKNOWN_FIELD', `O campo "${prefix}${key}" do manifesto não é conhecido e foi ignorado.`, where);
    }
  }
}
