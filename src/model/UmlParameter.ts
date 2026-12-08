/**
 * Параметр метода UML-модели.
 * Тип хранится только если он явно указан в исходном коде (null — тип не указан).
 */
export class UmlParameter {
  constructor(
    public readonly name: string,
    public readonly type: string | null,
    public readonly isOptional: boolean = false
  ) {}

  /** Текст параметра в нотации «имя: тип». */
  public getDisplayText(): string {
    const typePart = this.type === null ? '?' : this.type;
    return `${this.name}${this.isOptional ? '?' : ''}: ${typePart}`;
  }
}
