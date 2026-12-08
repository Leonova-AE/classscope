import type { UmlAttribute } from './UmlAttribute';
import type { UmlMethod } from './UmlMethod';

/**
 * Класс в UML-модели: имя, атрибуты, методы, сведения о наследовании
 * и положение объявления в исходном коде.
 *
 * Коллекции членов инкапсулированы: изменить их можно только через
 * методы addAttribute/addMethod, получить — через getAttributes/getMethods.
 *
 * Внешний класс (isExternal = true) — базовый класс, определение которого
 * отсутствует в анализируемом файле: он не имеет членов и не выдумывается.
 */
export class UmlClass {
  private readonly attributes: UmlAttribute[] = [];
  private readonly methods: UmlMethod[] = [];

  constructor(
    public readonly name: string,
    public readonly isExternal: boolean = false,
    public readonly isAbstract: boolean = false,
    public baseClassName: string | null = null,
    public readonly startLine: number = 0,
    public readonly startColumn: number = 0
  ) {}

  public addAttribute(attribute: UmlAttribute): void {
    this.attributes.push(attribute);
  }

  public addMethod(method: UmlMethod): void {
    this.methods.push(method);
  }

  public getAttributes(): readonly UmlAttribute[] {
    return this.attributes;
  }

  public getMethods(): readonly UmlMethod[] {
    return this.methods;
  }

  public getAttributeCount(): number {
    return this.attributes.length;
  }

  public getMethodCount(): number {
    return this.methods.length;
  }
}
