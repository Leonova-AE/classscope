import type { AnalysisStatistics } from '../model/types';
import type { SyntaxDiagnostic } from '../analyzer/SyntaxDiagnostic';

/**
 * Контракт представления (пользовательского интерфейса) для контроллера.
 * Контроллер зависит только от этого интерфейса, а не от DOM-реализации:
 * это абстракция и полиморфизм, позволяющие тестировать контроллер подменным представлением.
 */

export type AppStatusKind = 'idle' | 'success' | 'warning' | 'error';

/** Данные члена класса для панели сведений. */
export interface ClassMemberView {
  readonly text: string;
  readonly isStatic: boolean;
  readonly isAbstract: boolean;
}

/** Данные выбранного класса для панели сведений. */
export interface ClassDetailsData {
  readonly id: number;
  readonly name: string;
  readonly isExternal: boolean;
  readonly isAbstract: boolean;
  readonly baseClassName: string | null;
  readonly startLine: number;
  readonly startColumn: number;
  readonly attributes: readonly ClassMemberView[];
  readonly methods: readonly ClassMemberView[];
}

export interface AppView {
  getEditorValue(): string;
  setEditorValue(code: string): void;
  goToSourceLocation(line: number, column: number, highlightText: string): void;
  showDiagnostics(diagnostics: readonly SyntaxDiagnostic[]): void;
  setStatistics(statistics: AnalysisStatistics): void;
  setStatus(kind: AppStatusKind, message: string): void;
  renderDiagram(svgMarkup: string): void;
  clearDiagram(): void;
  showPlaceholder(message: string): void;
  showClassDetails(details: ClassDetailsData | null): void;
  highlightClass(classId: number | null): void;
  markDiagramOutdated(outdated: boolean): void;
}
