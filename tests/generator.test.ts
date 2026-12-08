import { describe, expect, it } from 'vitest';
import { SourceCodeAnalyzer } from '../src/analyzer/SourceCodeAnalyzer';
import { DiagramGenerator } from '../src/diagram/DiagramGenerator';
import { DiagramLayout } from '../src/diagram/DiagramLayout';
import type { UmlModel } from '../src/model/UmlModel';

const analyzer = new SourceCodeAnalyzer();
const generator = new DiagramGenerator(new DiagramLayout());

function generateFor(code: string): string {
  const { model } = analyzer.analyze(code);
  return generator.generate(model);
}

function generateFromModel(model: UmlModel): string {
  return generator.generate(model);
}

describe('DiagramGenerator — корректность SVG', () => {
  it('сценарий 12: создаёт корректный самодостаточный SVG', () => {
    const svg = generateFor('class A { x: number; run(): void; }');
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('viewBox="0 0 ');
    expect(svg).toMatch(/width="\d+"/);
    expect(svg).toMatch(/height="\d+"/);
    expect(svg).toContain('class="uml-class"');
    expect(svg).toContain('class="uml-name"');
  });

  it('количество блоков совпадает с числом классов модели', () => {
    const svg = generateFor('class First { } class Second { } class Third { }');
    const groups = svg.match(/<g class="uml-class/g);
    expect(groups).toHaveLength(3);
  });

  it('имена классов и подписи членов отображаются в SVG', () => {
    const svg = generateFor('class Counter { value: number; increment(): number; }');
    expect(svg).toContain('>Counter</text>');
    expect(svg).toContain('+ value: number');
    expect(svg).toContain('+ increment(): number');
  });

  it('обозначения видимости UML: + для public, - для private, # для protected', () => {
    const svg = generateFor('class A { public pub: string; private sec: string; protected guard: string; }');
    expect(svg).toContain('+ pub: string');
    expect(svg).toContain('- sec: string');
    expect(svg).toContain('# guard: string');
  });

  it('отсутствующий тип обозначается нейтральной пометкой «?»', () => {
    const svg = generateFor('class A { x; m() { } }');
    expect(svg).toContain('+ x: ?');
    expect(svg).toContain('+ m(): ?');
  });

  it('конструктор отображается как отдельная операция без возвращаемого типа', () => {
    const svg = generateFor('class User { constructor(name: string) { } }');
    expect(svg).toContain('+ constructor(name: string)');
    expect(svg).not.toContain('constructor(name: string):');
  });

  it('наследование: линия с незакрашенным треугольником к базовому классу', () => {
    const svg = generateFor('class Animal { } class Dog extends Animal { }');
    expect(svg).toContain('<polyline class="uml-inheritance"');
    expect(svg).toContain('marker-end="url(#uml-triangle)"');
    expect(svg).toContain('id="uml-triangle"');
    // Незакрашенный треугольник: белая заливка и тёмная обводка
    expect(svg).toContain('fill="#ffffff" stroke="#475569"');
  });

  it('отсутствие выдуманных связей: без extends нет линий наследования', () => {
    const svg = generateFor('class A { } class B { }');
    expect(svg).not.toContain('uml-inheritance');
    expect(svg).not.toContain('uml-triangle" orient');
    expect(svg).not.toContain('marker-end');
  });

  it('абстрактные классы и методы отображаются курсивом', () => {
    const svg = generateFor('abstract class Shape { abstract area(): number; }');
    expect(svg).toContain('font-style="italic"');
  });

  it('статические члены отображаются подчёркиванием', () => {
    const svg = generateFor('class S { static count: number = 0; static create(): S; }');
    expect(svg).toContain('text-decoration="underline"');
  });

  it('внешний класс помечается стереотипом «внешний класс» и не получает членов', () => {
    const svg = generateFor('class Car extends Vehicle { speed: number; }');
    expect(svg).toContain('внешний класс');
    expect(svg).toContain('>Vehicle</text>');
    const vehicleGroup = svg.slice(svg.indexOf('>Vehicle</text>'));
    expect(vehicleGroup).not.toContain('uml-attribute');
    expect(vehicleGroup).not.toContain('uml-method');
  });

  it('сценарий 11б: SVG детерминирован — одинаковая модель даёт одинаковую разметку', () => {
    const { model } = analyzer.analyze('class A { x: number; } class B extends A { }');
    expect(generateFromModel(model)).toBe(generateFromModel(model));
  });
});

describe('DiagramGenerator — безопасность', () => {
  it('специальные символы в именах экранируются и не внедряют разметку', () => {
    const svg = generateFor("class Weird { 'a\"b<c>': string; }");
    expect(svg).toContain('&lt;c&gt;');
    expect(svg).not.toContain('<c>');
    expect(svg).not.toContain('<script');
    expect(svg).not.toContain('onerror=');
  });

  it('атрибуты разметки не содержат пользовательских строк (только числовые id)', () => {
    // Имена членов-строк могут содержать произвольные символы HTML — они обязаны экранироваться.
    const svg = generateFor(`class Weird {\n  '"><svg onload=alert(1)>': number;\n  'a&b': string;\n}`);
    expect(svg).toContain('&lt;svg onload=alert(1)&gt;');
    expect(svg).toContain('a&amp;b');
    expect(svg).not.toContain('<svg onload');
    expect(svg).not.toContain('onerror=');
    // data-class-id — только числа
    const ids = svg.match(/data-class-id="([^"]*)"/g) ?? [];
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(id).toMatch(/^data-class-id="\d+"$/);
    }
  });
});
