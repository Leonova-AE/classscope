import simpleClassCode from '../../examples/01-simple-class.ts?raw';
import encapsulationCode from '../../examples/02-encapsulation.ts?raw';
import inheritanceCode from '../../examples/03-inheritance.ts?raw';
import hierarchyCode from '../../examples/04-hierarchy.ts?raw';
import libraryCode from '../../examples/05-library.ts?raw';

/**
 * Реестр демонстрационных примеров. Код примеров хранится в корневом каталоге
 * examples/ (реальные файлы .ts — их же можно открыть через «Загрузить файл»),
 * а сюда подключается как строка через импорт ?raw (средство Vite).
 */

export interface ExampleStatistics {
  readonly classes: number;
  readonly attributes: number;
  readonly methods: number;
  readonly relations: number;
}

export interface DemoExample {
  readonly id: string;
  readonly title: string;
  readonly code: string;
  readonly expected: ExampleStatistics;
}

export const EXAMPLES: readonly DemoExample[] = [
  {
    id: 'simple-class',
    title: '1. Простой класс',
    code: simpleClassCode,
    expected: { classes: 1, attributes: 3, methods: 3, relations: 0 }
  },
  {
    id: 'encapsulation',
    title: '2. Инкапсуляция',
    code: encapsulationCode,
    expected: { classes: 1, attributes: 4, methods: 6, relations: 0 }
  },
  {
    id: 'inheritance',
    title: '3. Наследование',
    code: inheritanceCode,
    expected: { classes: 2, attributes: 2, methods: 6, relations: 1 }
  },
  {
    id: 'hierarchy',
    title: '4. Трёхуровневая иерархия',
    code: hierarchyCode,
    expected: { classes: 3, attributes: 3, methods: 8, relations: 2 }
  },
  {
    id: 'library',
    title: '5. Библиотека',
    code: libraryCode,
    expected: { classes: 5, attributes: 9, methods: 14, relations: 2 }
  }
];

export function getExampleById(id: string): DemoExample | undefined {
  return EXAMPLES.find((example) => example.id === id);
}
