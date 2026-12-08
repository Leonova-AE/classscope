import { describe, expect, it } from 'vitest';
import { SourceCodeAnalyzer } from '../src/analyzer/SourceCodeAnalyzer';
import {
  DiagramLayout,
  LAYOUT_CONSTANTS,
  estimateTextWidth
} from '../src/diagram/DiagramLayout';
import type { LayoutResult } from '../src/diagram/DiagramLayout';
import { EXAMPLES } from '../src/examples/index';

const analyzer = new SourceCodeAnalyzer();
const layout = new DiagramLayout();

function computeFor(code: string): LayoutResult {
  const { model } = analyzer.analyze(code);
  return layout.compute(model);
}

function boxesOverlap(a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

describe('DiagramLayout — компоновка', () => {
  it('базовый класс располагается выше производного (цепочка из трёх уровней)', () => {
    const result = computeFor('class A { } class B extends A { } class C extends B { }');
    const byName = new Map(result.boxes.map((box) => [box.className, box]));
    const a = byName.get('A');
    const b = byName.get('B');
    const c = byName.get('C');
    expect(a && b && a.y < b.y).toBe(true);
    expect(b && c && b.y < c.y).toBe(true);
  });

  it('блоки классов не пересекаются для всех пяти демонстрационных примеров', () => {
    for (const example of EXAMPLES) {
      const { model } = analyzer.analyze(example.code);
      const result = layout.compute(model);
      for (let i = 0; i < result.boxes.length; i++) {
        for (let j = i + 1; j < result.boxes.length; j++) {
          const first = result.boxes[i];
          const second = result.boxes[j];
          expect(boxesOverlap(first, second), `Пример «${example.title}»: блоки ${first?.className} и ${second?.className} пересекаются`).toBe(false);
        }
      }
    }
  });

  it('высота блока растёт с числом членов', () => {
    const result = computeFor('class Small { a: number; } class Big { a: number; b: number; c: number; d(): void; e(): void; f(): void; }');
    const small = result.boxes.find((box) => box.className === 'Small');
    const big = result.boxes.find((box) => box.className === 'Big');
    expect(small && big && big.height > small.height).toBe(true);
  });

  it('все блоки лежат внутри границ холста', () => {
    const result = computeFor('class A { } class B extends A { } class C { x: number; }');
    for (const box of result.boxes) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(result.width);
      expect(box.y + box.height).toBeLessThanOrEqual(result.height);
    }
    expect(result.width).toBeGreaterThan(0);
    expect(result.height).toBeGreaterThan(0);
  });

  it('компоновка детерминирована', () => {
    const code = 'class Base { shared: number; } class Left extends Base { } class Right extends Base { } class Solo { }';
    const first = computeFor(code);
    const second = computeFor(code);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it('длинные подписи усекаются и помещаются в блок по оценке ширины', () => {
    const result = computeFor(
      'class VeryLongClassNameExample { veryLongAttributeNameForTesting: string; doSomethingWithLongParameters(firstParameter: string, secondParameter: number): string; }'
    );
    for (const box of result.boxes) {
      for (const row of [...box.attributeRows, ...box.methodRows]) {
        const estimated = estimateTextWidth(row.text, LAYOUT_CONSTANTS.rowFontSize);
        expect(estimated).toBeLessThanOrEqual(box.width - LAYOUT_CONSTANTS.paddingX * 2);
        expect(row.text.length).toBeLessThanOrEqual(40);
      }
    }
    const longNameBox = result.boxes.find((box) => box.className.startsWith('VeryLong'));
    expect(longNameBox?.className).toBe('VeryLongClassNameExample'); // имя в модели не усекается
  });

  it('внешний класс получает собственный блок', () => {
    const result = computeFor('class Car extends Vehicle { speed: number; }');
    expect(result.boxes.map((box) => box.className).sort()).toEqual(['Car', 'Vehicle']);
    expect(result.boxes.find((box) => box.className === 'Vehicle')?.isExternal).toBe(true);
    // Линия наследования одна и соединяет Car -> Vehicle
    expect(result.edges).toHaveLength(1);
    expect(result.edges[0]?.fromId).toBe(result.boxes.findIndex((box) => box.className === 'Car'));
    expect(result.edges[0]?.toId).toBe(result.boxes.findIndex((box) => box.className === 'Vehicle'));
  });

  it('линия наследования идёт от производного блока к нижней грани базового', () => {
    const result = computeFor('class Animal { } class Dog extends Animal { }');
    const edge = result.edges[0];
    const animal = result.boxes.find((box) => box.className === 'Animal');
    const dog = result.boxes.find((box) => box.className === 'Dog');
    expect(edge && animal && dog).toBeTruthy();
    if (!edge || !animal || !dog) return;
    const first = edge.points[0];
    const last = edge.points[edge.points.length - 1];
    expect(first?.y).toBe(dog.y); // выход из верхней грани Dog
    expect(last?.y).toBe(animal.y + animal.height); // конец на нижней грани Animal
  });
});
