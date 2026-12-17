import type { Diagnostic, ProjectPlan } from '@mysetlist/core';

/** Segundos no formato `m:ss` (minutos podem passar de 59: uma setlist longa vira `75:30`). */
export function formatTime(totalSeconds: number): string {
  const whole = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(whole / 60);
  const seconds = String(whole % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Tira o prefixo `Música "X" (VS): ` que o motor põe nas mensagens, já que o grupo traz a música. */
function withoutSongPrefix(message: string, songName: string): string {
  const prefix = new RegExp(`^Música "${songName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}" \\((?:VS|click)\\): `);
  return message.replace(prefix, '');
}

const FIELD_LABELS = { vs: 'VS', click: 'click', name: 'nome' } as const;

function line(diagnostic: Diagnostic, message: string): string {
  const kind = diagnostic.severity === 'error' ? 'erro' : diagnostic.severity === 'warning' ? 'aviso' : 'info';
  const field = diagnostic.subject?.field === undefined ? '' : ` (${FIELD_LABELS[diagnostic.subject.field]})`;
  return `  - ${kind}${field}: ${message}`;
}

/**
 * Texto com todos os problemas, em português: primeiro os gerais (manifesto, projeto-base,
 * destino) e depois os de cada música, agrupados por música na ordem em que aparecem.
 */
export function formatDiagnostics(diagnostics: readonly Diagnostic[]): string {
  if (diagnostics.length === 0) return '';
  const errors = diagnostics.filter((d) => d.severity === 'error').length;
  const warnings = diagnostics.filter((d) => d.severity === 'warning').length;

  // Agrupa pelo id da música (duas músicas podem ter o mesmo nome) e mostra o nome.
  const general: Diagnostic[] = [];
  const songs = new Map<string, { name: string; items: Diagnostic[] }>();
  for (const diagnostic of diagnostics) {
    const { songId, songName } = diagnostic.subject ?? {};
    const key = songId ?? songName;
    if (key === undefined) {
      general.push(diagnostic);
      continue;
    }
    const group = songs.get(key) ?? { name: songName ?? key, items: [] };
    group.items.push(diagnostic);
    songs.set(key, group);
  }

  const counts: string[] = [];
  if (errors > 0) counts.push(plural(errors, 'erro', 'erros'));
  if (warnings > 0) counts.push(plural(warnings, 'aviso', 'avisos'));
  const header =
    errors > 0
      ? `Não foi possível gerar o projeto: ${counts.join(' e ')}.`
      : warnings > 0
        ? `${counts.join(' e ')}:`
        : 'Informações:';
  const out: string[] = [header, ''];

  if (general.length > 0) {
    out.push('Geral', ...general.map((d) => line(d, d.message)), '');
  }
  for (const { name, items } of songs.values()) {
    out.push(`Música "${name}"`, ...items.map((d) => line(d, withoutSongPrefix(d.message, name))), '');
  }
  return out.join('\n');
}

/** Resumo de uma geração bem-sucedida: caminho do `.als` e o início de cada música. */
export function formatSummary(plan: ProjectPlan, alsPath: string): string {
  const roles = new Map<string, string>();
  for (const track of plan.tracks) {
    for (const clip of track.clips) roles.set(clip.songId, track.role === 'vs' ? 'VS' : 'Click');
  }
  const times = plan.markers.map((marker) => formatTime(marker.startSeconds));
  const timeWidth = Math.max(1, ...times.map((time) => time.length));
  const indexWidth = String(plan.markers.length).length;

  const rows = plan.markers.map(
    (marker, index) =>
      `  ${String(index + 1).padStart(indexWidth)}. ${(times[index] ?? '').padStart(timeWidth)}  ${marker.name}  [${roles.get(marker.songId) ?? '?'}]`,
  );
  return [
    'Projeto gerado com sucesso.',
    `Arquivo do Live: ${alsPath}`,
    '',
    'Músicas na linha do tempo (início  nome  [track]):',
    ...rows,
    '',
    `Duração total: ${formatTime(plan.totalDurationSeconds)}`,
    '',
  ].join('\n');
}
