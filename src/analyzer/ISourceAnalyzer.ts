import type { UmlModel } from '../model/UmlModel';
import type { SyntaxDiagnostic } from './SyntaxDiagnostic';

/**
 * Контракт статического анализатора исходного кода TypeScript.
 * Выделен в интерфейс, чтобы контроллер зависел от абстракции,
 * а не от конкретной реализации (абстракция, полиморфизм, тестируемость).
 */
export interface ISourceAnalyzer {
  /** Анализирует исходный код и возвращает UML-модель с синтаксическими диагностиками. */
  analyze(sourceCode: string): AnalysisResult;
}

/** Результат анализа: модель классов и список синтаксических ошибок с номерами строк. */
export interface AnalysisResult {
  readonly model: UmlModel;
  readonly diagnostics: readonly SyntaxDiagnostic[];
}
