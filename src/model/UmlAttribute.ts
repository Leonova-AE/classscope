import type { Visibility } from './types';
import { visibilitySymbol } from './types';

/**
 * Атрибут класса UML-модели.
 * Хранит имя, явно указанный тип, видимость и дополнительные признаки
 * (статический, доступный только для чтения).
 */
export class UmlAttribute {
  constructor(
    public readonly name: string,
    public readonly type: string | null,
    public readonly visibility: Visibility = 'public',
    public readonly isStatic: boolean = false,
    public readonly isReadonly: boolean = false
  ) {}

  /** Текст атрибута в нотации UML: «+ имя: тип». Отсутствующий тип обозначается «?». */
  public getDisplayText(): string {
    const sign = visibilitySymbol(this.visibility);
    const typePart = this.type === null ? '?' : this.type;
    return `${sign} ${this.name}: ${typePart}`;
  }
}
