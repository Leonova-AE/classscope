import type { UmlModel } from '../model/UmlModel';

/**
 * Контракт генератора UML-диаграмм: преобразует объектную модель в строку SVG.
 * Выделен в интерфейс, чтобы контроллер и тесты могли использовать подменные реализации.
 */
export interface IDiagramGenerator {
  /** Строит SVG-диаграмму по UML-модели. Результат детерминирован. */
  generate(model: UmlModel): string;
}
