export type Severity = 'error' | 'warning' | 'info';

/** Campo de uma música ao qual um diagnóstico se refere. */
export type SongField = 'name' | 'vs' | 'click';

/** Onde o problema aconteceu, para o usuário saber o que corrigir. */
export interface DiagnosticSubject {
  songId?: string;
  songName?: string;
  field?: SongField;
  path?: string;
}

export interface Diagnostic {
  /** Código estável, usado pela interface e pelos testes. */
  code: string;
  severity: Severity;
  /** Mensagem em português, pronta para o usuário. */
  message: string;
  subject?: DiagnosticSubject;
}

export function createDiagnostic(
  severity: Severity,
  code: string,
  message: string,
  subject?: DiagnosticSubject,
): Diagnostic {
  return subject === undefined
    ? { code, severity, message }
    : { code, severity, message, subject };
}

export function hasErrors(diagnostics: readonly Diagnostic[]): boolean {
  return diagnostics.some((d) => d.severity === 'error');
}

/** Acumula diagnósticos de várias etapas sem parar no primeiro erro. */
export class DiagnosticCollector {
  private readonly items: Diagnostic[] = [];

  add(diagnostic: Diagnostic): void {
    this.items.push(diagnostic);
  }

  error(code: string, message: string, subject?: DiagnosticSubject): void {
    this.add(createDiagnostic('error', code, message, subject));
  }

  warning(code: string, message: string, subject?: DiagnosticSubject): void {
    this.add(createDiagnostic('warning', code, message, subject));
  }

  info(code: string, message: string, subject?: DiagnosticSubject): void {
    this.add(createDiagnostic('info', code, message, subject));
  }

  addAll(diagnostics: readonly Diagnostic[]): void {
    this.items.push(...diagnostics);
  }

  get hasErrors(): boolean {
    return hasErrors(this.items);
  }

  toArray(): Diagnostic[] {
    return [...this.items];
  }
}

/** Resultado de uma operação que pode falhar com diagnósticos em vez de exceção. */
export type Result<T> =
  | { ok: true; value: T; diagnostics: Diagnostic[] }
  | { ok: false; diagnostics: Diagnostic[] };

export function succeed<T>(value: T, diagnostics: Diagnostic[] = []): Result<T> {
  return { ok: true, value, diagnostics };
}

export function fail<T = never>(diagnostics: Diagnostic[]): Result<T> {
  return { ok: false, diagnostics };
}
