import type { UmlParameter } from './UmlParameter';
import type { Visibility } from './types';
import { visibilitySymbol } from './types';

/**
 * Метод (операция) класса UML-модели.
 * Конструктор представляется отдельной операцией с именем «constructor»
 * и флагом isConstructor (возвращаемый тип у конструктора не отображается).
 */
export class UmlMethod {
  constructor(
    public readonly name: string,
    public readonly parameters: readonly UmlParameter[],
    public readonly returnType: string | null,
    public readonly visibility: Visibility = 'public',
    public readonly isStatic: boolean = false,
    public readonly isAbstract: boolean = false,
    public readonly isConstructor: boolean = false
  ) {}

  /** Текст метода в нотации UML: «+ имя(параметры): возвращаемыйТип». */
  public getDisplayText(): string {
    const sign = visibilitySymbol(this.visibility);
    const parameterList = this.parameters.map((parameter) => parameter.getDisplayText()).join(', ');
    const returnPart = this.isConstructor ? '' : `: ${this.returnType ?? '?'}`;
    return `${sign} ${this.name}(${parameterList})${returnPart}`;
  }
}
