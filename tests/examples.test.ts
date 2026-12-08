import { describe, expect, it } from 'vitest';
import { SourceCodeAnalyzer } from '../src/analyzer/SourceCodeAnalyzer';
import { EXAMPLES, getExampleById } from '../src/examples/index';
import { UmlClass } from '../src/model/UmlClass';
import { UmlModel } from '../src/model/UmlModel';

const analyzer = new SourceCodeAnalyzer();

describe('Демонстрационные примеры', () => {
  it('реестр содержит пять примеров с ожидаемой статистикой', () => {
    expect(EXAMPLES).toHaveLength(5);
    expect(getExampleById('simple-class')).toBeDefined();
    expect(getExampleById('library')).toBeDefined();
    expect(getExampleById('no-such-example')).toBeUndefined();
  });

  for (const example of EXAMPLES) {
    it(`пример «${example.title}»: анализатор находит ожидаемые количества элементов`, () => {
      const { model, diagnostics } = analyzer.analyze(example.code);
      expect(diagnostics, 'пример должен быть синтаксически корректным').toHaveLength(0);
      const statistics = model.getStatistics();
      expect(statistics.classCount).toBe(example.expected.classes);
      expect(statistics.attributeCount).toBe(example.expected.attributes);
      expect(statistics.methodCount).toBe(example.expected.methods);
      expect(statistics.relationCount).toBe(example.expected.relations);
    });
  }

  it('пример «Библиотека»: связи наследования корректны', () => {
    const example = getExampleById('library');
    expect(example).toBeDefined();
    const { model } = analyzer.analyze(example!.code);
    const relations = model.getInheritanceRelations().map((relation) => `${relation.derivedName}->${relation.baseName}`).sort();
    expect(relations).toEqual(['ElectronicBook->Book', 'PrintedBook->Book']);
  });

  it('пример «Наследование»: Dog переопределяет makeSound из Animal', () => {
    const example = getExampleById('inheritance');
    expect(example).toBeDefined();
    const { model } = analyzer.analyze(example!.code);
    const dog = model.findClassByName('Dog');
    expect(dog?.baseClassName).toBe('Animal');
    const overridden = dog?.getMethods().find((method) => method.name === 'makeSound');
    expect(overridden?.returnType).toBe('string');
  });

  it('модель собственного класса UmlClass анализируется анализатором (самопроверка)', () => {
    // Проверяем, что анализатор справляется с классом самого приложения,
    // воспроизведя его фрагмент в тексте (аналог инструкции из README).
    const source = [
      'import type { UmlAttribute } from "./UmlAttribute";',
      'import type { UmlMethod } from "./UmlMethod";',
      '',
      'export class UmlClass {',
      '  private readonly attributes: UmlAttribute[] = [];',
      '  private readonly methods: UmlMethod[] = [];',
      '',
      '  constructor(',
      '    public readonly name: string,',
      '    public readonly isExternal: boolean = false,',
      '    public readonly isAbstract: boolean = false,',
      '    public baseClassName: string | null = null,',
      '    public readonly startLine: number = 0,',
      '    public readonly startColumn: number = 0',
      '  ) {}',
      '',
      '  public addAttribute(attribute: UmlAttribute): void {',
      '    this.attributes.push(attribute);',
      '  }',
      '',
      '  public getAttributes(): readonly UmlAttribute[] {',
      '    return this.attributes;',
      '  }',
      '}'
    ].join('\n');
    const { model, diagnostics } = analyzer.analyze(source);
    expect(diagnostics).toHaveLength(0);
    const umlClass = model.findClassByName('UmlClass');
    expect(umlClass).toBeDefined();
    // 3 атрибута объявлены параметрами конструктора (name, baseClassName, startLine + ещё 3)
    expect(umlClass!.getAttributeCount()).toBeGreaterThanOrEqual(6);
    expect(umlClass!.getMethodCount()).toBeGreaterThanOrEqual(3);
    // Проверка связности модели: построим модель с этим классом и наследником
    const manualModel = new UmlModel();
    manualModel.addClass(new UmlClass('UmlClass', false, false, null, 1, 1));
    manualModel.addClass(new UmlClass('SpecialClass', false, false, 'UmlClass', 2, 1));
    expect(manualModel.getStatistics().relationCount).toBe(1);
  });
});
