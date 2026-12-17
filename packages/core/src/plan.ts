import { DiagnosticCollector, fail, succeed, type Result } from './diagnostics.js';
import { planSetlist, type SetlistPlan } from './planner.js';
import type { Setlist } from './setlist.js';

/**
 * Plano de projeto: neutro de DAW e expresso em segundos.
 * Cada exportador (Ableton, Reaper...) traduz este plano para o seu formato.
 */

export type TrackRole = 'vs' | 'click';

/**
 * Saída de áudio de uma track. Ausente significa "manter a do projeto-base".
 * `pair` conta a partir de 1 (1 = saídas 1/2, 2 = saídas 3/4...).
 */
export type OutputRoute = { readonly kind: 'stereoPair'; readonly pair: number };

export interface PlanClip {
  readonly songId: string;
  /** Arquivo de áudio de origem; o planejamento não o copia nem o altera. */
  readonly sourcePath: string;
  readonly startSeconds: number;
  /** Duração do áudio. */
  readonly durationSeconds: number;
  /** Ganho em dB. Ausente significa "sem ajuste". */
  readonly gainDb?: number;
}

export interface PlanTrack {
  readonly role: TrackRole;
  readonly clips: readonly PlanClip[];
  readonly output?: OutputRoute;
}

export interface PlanMarker {
  readonly songId: string;
  readonly name: string;
  readonly startSeconds: number;
}

export interface ProjectPlan {
  /** Sempre duas tracks, nesta ordem: VS e Click. */
  readonly tracks: readonly [PlanTrack, PlanTrack];
  readonly markers: readonly PlanMarker[];
  readonly totalDurationSeconds: number;
}

export interface ClipGain {
  readonly songId: string;
  readonly role: TrackRole;
  readonly gainDb: number;
}

export interface PlanOptions {
  readonly gains?: readonly ClipGain[];
  readonly outputs?: Partial<Record<TrackRole, OutputRoute>>;
}

/** Monta o plano de projeto a partir do planejamento sequencial. */
export function buildProjectPlan(plan: SetlistPlan, options: PlanOptions = {}): Result<ProjectPlan> {
  const diagnostics = new DiagnosticCollector();
  const gainFor = new Map<string, number>();

  for (const gain of options.gains ?? []) {
    const target = plan.songs.find((p) => p.song.id === gain.songId);
    const subject = { songId: gain.songId, field: gain.role };
    if (target === undefined || target.song.kind !== gain.role) {
      diagnostics.error(
        'GAIN_TARGET_NOT_FOUND',
        `Não há clip de ${gain.role === 'vs' ? 'VS' : 'click'} para ajustar o ganho da música "${gain.songId}".`,
        subject,
      );
      continue;
    }
    if (!Number.isFinite(gain.gainDb)) {
      diagnostics.error('INVALID_GAIN', `O ganho informado para a música "${gain.songId}" não é um número.`, subject);
      continue;
    }
    const key = `${gain.songId}:${gain.role}`;
    if (gainFor.has(key)) {
      diagnostics.error(
        'DUPLICATE_GAIN',
        `O ganho da música "${gain.songId}" foi informado mais de uma vez.`,
        subject,
      );
      continue;
    }
    gainFor.set(key, gain.gainDb);
  }
  for (const [role, route] of Object.entries(options.outputs ?? {}) as [TrackRole, OutputRoute | undefined][]) {
    if (route !== undefined && !(Number.isInteger(route.pair) && route.pair >= 1)) {
      diagnostics.error(
        'INVALID_OUTPUT_ROUTE',
        `O par de saída da track de ${role === 'vs' ? 'VS' : 'click'} é inválido (${route.pair}): use um inteiro a partir de 1.`,
        { field: role },
      );
    }
  }
  if (diagnostics.hasErrors) {
    return fail(diagnostics.toArray());
  }

  const vsClips: PlanClip[] = [];
  const clickClips: PlanClip[] = [];
  const markers: PlanMarker[] = [];

  for (const { song, startSeconds } of plan.songs) {
    markers.push({ songId: song.id, name: song.name, startSeconds });
    // Cada música gera um único clip: VS na track de VS, click na track de Click.
    if (song.kind === 'vs') {
      vsClips.push(clip(song.id, song.vs, startSeconds, gainFor.get(`${song.id}:vs`)));
    } else {
      clickClips.push(clip(song.id, song.click, startSeconds, gainFor.get(`${song.id}:click`)));
    }
  }

  return succeed({
    tracks: [track('vs', vsClips, options.outputs?.vs), track('click', clickClips, options.outputs?.click)],
    markers,
    totalDurationSeconds: plan.totalDurationSeconds,
  });
}

/** Atalho: planeja a setlist e monta o plano de projeto. */
export function planProject(setlist: Setlist, options: PlanOptions = {}): Result<ProjectPlan> {
  const sequence = planSetlist(setlist);
  if (!sequence.ok) return fail(sequence.diagnostics);
  const project = buildProjectPlan(sequence.value, options);
  return project.ok ? succeed(project.value, [...sequence.diagnostics, ...project.diagnostics]) : project;
}

function clip(
  songId: string,
  audio: { path: string; durationSeconds: number },
  startSeconds: number,
  gainDb: number | undefined,
): PlanClip {
  const base = { songId, sourcePath: audio.path, startSeconds, durationSeconds: audio.durationSeconds };
  return gainDb === undefined ? base : { ...base, gainDb };
}

function track(role: TrackRole, clips: PlanClip[], output: OutputRoute | undefined): PlanTrack {
  return output === undefined ? { role, clips } : { role, clips, output };
}
