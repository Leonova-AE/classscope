import { describe, expect, it } from 'vitest';
import { SourceCodeAnalyzer } from '../src/analyzer/SourceCodeAnalyzer';
import type { UmlModel } from '../src/model/UmlModel';

const analyzer = new SourceCodeAnalyzer();
const analyze = (code: string) => analyzer.analyze(code);

/** Сериализация модели для проверки детерминированности. */
function serialize(model: UmlModel): string {
  return JSON.stringify(
    model.getClasses().map((umlClass) => ({
      name: umlClass.name,
      isExternal: umlClass.isExternal,
      isAbstract: umlClass.isAbstract,
      base: umlClass.baseClassName,
      line: umlClass.startLine,
      column: umlClass.startColumn,
      attributes: umlClass.getAttributes().map((a) => [a.name, a.type, a.visibility, a.isStatic, a.isReadonly]),
      methods: umlClass.getMethods().map((m) => [
        m.name,
        m.parameters.map((p) => [p.name, p.type, p.isOptional]),
        m.returnType,
        m.visibility,
        m.isStatic,
        m.isAbstract,
        m.isConstructor
      ])
    }))
  );
}

describe('SourceCodeAnalyzer — базовый анализ классов', () => {
  it('сценарий 1: обнаруживает один класс с именем и членами', () => {
    const { model, diagnostics } = analyze(
      'class Counter { value: number = 0; increment(): number { this.value++; return this.value; } }'
    );
    expect(diagnostics).toHaveLength(0);
    expect(model.getClasses()).toHaveLength(1);
    const counter = model.getClasses()[0];
    expect(counter?.name).toBe('Counter');
    expect(counter?.getAttributeCount()).toBe(1);
    expect(counter?.getMethodCount()).toBe(1);
  });

  it('сценарий 2: извлекает атрибуты с явно указанными типами', () => {
    const { model } = analyze(
      'class Person { name: string; age: number; isActive: boolean; scores: number[]; address: string | null; }'
    );
    const person = model.getClasses()[0];
    const types = person?.getAttributes().map((attribute) => attribute.type);
    expect(types).toEqual(['string', 'number', 'boolean', 'number[]', 'string | null']);
  });

  it('сценарий 3: извлекает методы, параметры и возвращаемые типы', () => {
    const { model } = analyze(
      'class Calc { add(a: number, b: number): number { return a + b; } greet(name: string, greeting?: string): string { return ""; } }'
    );
    const calc = model.getClasses()[0];
    const add = calc?.getMethods()[0];
    expect(add?.name).toBe('add');
    expect(add?.parameters.map((p) => p.name)).toEqual(['a', 'b']);
    expect(add?.parameters.map((p) => p.type)).toEqual(['number', 'number']);
    expect(add?.returnType).toBe('number');
    const greet = calc?.getMethods()[1];
    expect(greet?.parameters[1]?.isOptional).toBe(true);
    expect(greet?.parameters[1]?.type).toBe('string');
    expect(greet?.returnType).toBe('string');
  });

  it('сценарий 4: определяет модификаторы public/private/protected, static и readonly', () => {
    const { model } = analyze(
      'class A { public a: string; private b: number; protected c: boolean; static d: string; readonly e: number; f: string; }'
    );
    const attrs = model.getClasses()[0]?.getAttributes() ?? [];
    expect(attrs.map((attribute) => attribute.visibility)).toEqual([
      'public', 'private', 'protected', 'public', 'public', 'public'
    ]);
    expect(attrs[3]?.isStatic).toBe(true);
    expect(attrs[3]?.isReadonly).toBe(false);
    expect(attrs[4]?.isReadonly).toBe(true);
    expect(attrs[5]?.visibility).toBe('public'); // по умолчанию public
  });

  it('конструктор представляется отдельной операцией, параметры-свойства становятся атрибутами', () => {
    const { model } = analyze('class Point { constructor(private x: number, public readonly y: number) {} }');
    const point = model.getClasses()[0];
    const constructorMethod = point?.getMethods().find((method) => method.name === 'constructor');
    expect(constructorMethod).toBeDefined();
    expect(constructorMethod?.isConstructor).toBe(true);
    expect(constructorMethod?.parameters.map((p) => p.name)).toEqual(['x', 'y']);
    const attributes = point?.getAttributes() ?? [];
    expect(attributes.map((a) => a.name)).toEqual(['x', 'y']);
    expect(attributes[0]?.visibility).toBe('private');
    expect(attributes[1]?.visibility).toBe('public');
    expect(attributes[1]?.isReadonly).toBe(true);
  });

  it('абстрактный класс и абстрактный метод помечаются', () => {
    const { model } = analyze('abstract class Shape { abstract area(): number; }');
    const shape = model.getClasses()[0];
    expect(shape?.isAbstract).toBe(true);
    expect(shape?.getMethods()[0]?.isAbstract).toBe(true);
  });

  it('export и export default не мешают обнаружению классов', () => {
    const { model } = analyze('export class Exported { ok: boolean; } export default class Defaulted { }');
    expect(model.getClasses().map((c) => c.name)).toEqual(['Exported', 'Defaulted']);
  });

  it('getter и setter отображаются как операции get/set с типами', () => {
    const { model } = analyze(
      'class Person { private _name: string = ""; get name(): string { return this._name; } set name(value: string) { this._name = value; } }'
    );
    const methods = model.getClasses()[0]?.getMethods().map((method) => method.name) ?? [];
    expect(methods).toEqual(['get name', 'set name']);
  });

  it('статические атрибуты и методы помечаются', () => {
    const { model } = analyze('class S { static count: number = 0; static create(): S { return new S(); } }');
    const s = model.getClasses()[0];
    expect(s?.getAttributes()[0]?.isStatic).toBe(true);
    expect(s?.getMethods()[0]?.isStatic).toBe(true);
  });

  it('сохраняет положение объявления: строка и столбец', () => {
    const { model } = analyze('\n\n  class Positioned { value: number; }');
    const positioned = model.getClasses()[0];
    expect(positioned?.startLine).toBe(3);
    expect(positioned?.startColumn).toBe(3);
  });
});

describe('SourceCodeAnalyzer — множественные классы и наследование', () => {
  it('сценарий 5: несколько независимых классов сохраняют порядок объявлений', () => {
    const { model } = analyze('class First { a: number; } class Second { b: string; } class Third { }');
    expect(model.getClasses().map((c) => c.name)).toEqual(['First', 'Second', 'Third']);
    expect(model.getInheritanceRelations()).toHaveLength(0);
  });

  it('сценарий 6: наследование двух классов даёт одну связь derived -> base', () => {
    const { model } = analyze('class Animal { name: string; } class Dog extends Animal { }');
    const relations = model.getInheritanceRelations();
    expect(relations).toEqual([{ derivedName: 'Dog', baseName: 'Animal' }]);
    expect(model.findClassByName('Dog')?.baseClassName).toBe('Animal');
  });

  it('сценарий 7: многоуровневое наследование (цепочка из трёх классов)', () => {
    const { model } = analyze('class A { } class B extends A { } class C extends B { }');
    const relations = model.getInheritanceRelations();
    expect(relations).toEqual([
      { derivedName: 'B', baseName: 'A' },
      { derivedName: 'C', baseName: 'B' }
    ]);
  });

  it('сценарий доп.: implements не считается наследованием', () => {
    const { model } = analyze('interface Runnable { run(): void; } class Cat implements Runnable { }');
    expect(model.getClasses()).toHaveLength(1); // интерфейсы в модель не включаются
    expect(model.getClasses()[0]?.name).toBe('Cat');
    expect(model.getInheritanceRelations()).toHaveLength(0);
  });

  it('сценарий доп.: внешний базовый класс получает узел без выдуманных членов', () => {
    const { model } = analyze('class Car extends Vehicle { speed: number; }');
    expect(model.getClasses()).toHaveLength(2);
    const vehicle = model.findClassByName('Vehicle');
    expect(vehicle?.isExternal).toBe(true);
    expect(vehicle?.getAttributeCount()).toBe(0);
    expect(vehicle?.getMethodCount()).toBe(0);
    expect(vehicle?.startLine).toBe(0);
    expect(model.getInheritanceRelations()).toEqual([{ derivedName: 'Car', baseName: 'Vehicle' }]);
  });
});

describe('SourceCodeAnalyzer — граничные случаи', () => {
  it('сценарий 8: пустой исходный текст — модель без классов и без ошибок', () => {
    const { model, diagnostics } = analyze('');
    expect(diagnostics).toHaveLength(0);
    expect(model.isEmpty()).toBe(true);
  });

  it('сценарий 8б: текст из одних пробелов и переводов строк', () => {
    const { model, diagnostics } = analyze('   \n\n  \n');
    expect(diagnostics).toHaveLength(0);
    expect(model.isEmpty()).toBe(true);
  });

  it('сценарий 9: код без классов — 0 классов, 0 ошибок', () => {
    const { model, diagnostics } = analyze('function hi(): string { return "hi"; } const x: number = 1;');
    expect(diagnostics).toHaveLength(0);
    expect(model.isEmpty()).toBe(true);
  });

  it('сценарий 10: синтаксическая ошибка даёт диагностику с номером строки', () => {
    const { diagnostics } = analyze('class A {\n  x: = 1;\n}');
    expect(diagnostics.length).toBeGreaterThan(0);
    expect(diagnostics[0]?.line).toBe(2);
    expect(diagnostics[0]?.column).toBeGreaterThan(0);
    expect(diagnostics[0]?.message.length).toBeGreaterThan(0);
  });

  it('сценарий доп.: слово class в комментариях и строках не создаёт классов', () => {
    const { model, diagnostics } = analyze(
      [
        '// class FakeOne { }',
        '/* class FakeTwo { } */',
        'const message: string = "class FakeThree { }";',
        '',
        'class Real { value: number; }'
      ].join('\n')
    );
    expect(diagnostics).toHaveLength(0);
    expect(model.getClasses()).toHaveLength(1);
    expect(model.getClasses()[0]?.name).toBe('Real');
  });

  it('сценарий 11: повторный анализ изменённого кода отражает изменения', () => {
    const first = analyze('class A { x: number; }');
    expect(first.model.getClasses()[0]?.getAttributes()[0]?.type).toBe('number');

    const second = analyze('class A { x: string; private y: boolean; }');
    const a = second.model.getClasses()[0];
    expect(a?.getAttributeCount()).toBe(2);
    expect(a?.getAttributes()[0]?.type).toBe('string');
    expect(a?.getAttributes()[1]?.visibility).toBe('private');
  });

  it('анализ детерминирован: одинаковый вход — одинаковая модель', () => {
    const code = 'class P { name: string; constructor(name: string) { this.name = name; } } class Q extends P { }';
    const first = analyze(code);
    const second = analyze(code);
    expect(serialize(first.model)).toBe(serialize(second.model));
    expect(first.diagnostics).toEqual(second.diagnostics);
  });
});
