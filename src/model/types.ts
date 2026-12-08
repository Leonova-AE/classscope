/**
 * Общие типы объектной модели UML, не зависящие ни от DOM, ни от TypeScript Compiler API.
 */

/** Видимость члена класса в нотации UML: + public, - private, # protected. */
export type Visibility = 'public' | 'private' | 'protected';

/** Связь непосредственного наследования: производный класс расширяет базовый. */
export interface InheritanceRelation {
  readonly derivedName: string;
  readonly baseName: string;
}

/** Итоговая статистика анализа модели. */
export interface AnalysisStatistics {
  readonly classCount: number;
  readonly attributeCount: number;
  readonly methodCount: number;
  readonly relationCount: number;
}

/** Возвращает символ видимости UML для заданного модификатора доступа. */
export function visibilitySymbol(visibility: Visibility): string {
  if (visibility === 'private') {
    return '-';
  }
  if (visibility === 'protected') {
    return '#';
  }
  return '+';
}
