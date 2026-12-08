/** Синтаксическая ошибка, обнаруженная при разборе исходного кода. */
export interface SyntaxDiagnostic {
  /** Номер строки (начиная с 1). */
  readonly line: number;
  /** Номер столбца (начиная с 1). */
  readonly column: number;
  /** Текст сообщения компилятора TypeScript. */
  readonly message: string;
}
