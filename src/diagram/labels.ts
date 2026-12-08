import type { UmlAttribute } from '../model/UmlAttribute';
import type { UmlMethod } from '../model/UmlMethod';
import { visibilitySymbol } from '../model/types';

/**
 * Форматирование подписей членов класса в нотации UML.
 * Используется компоновщиком (расчёт ширины текста), генератором SVG (отображение)
 * и панелью сведений интерфейса — единый источник текстовых представлений.
 */

/** «+ имя: тип». Отсутствующий в коде тип обозначается «?» (нейтральная пометка). */
export function formatAttributeText(attribute: UmlAttribute): string {
  const sign = visibilitySymbol(attribute.visibility);
  const typePart = attribute.type === null ? '?' : attribute.type;
  return `${sign} ${attribute.name}: ${typePart}`;
}

/** «+ имя(параметры): возвращаемыйТип». У конструктора возвращаемый тип не отображается. */
export function formatMethodText(method: UmlMethod): string {
  const sign = visibilitySymbol(method.visibility);
  const parameterList = method.parameters.map((parameter) => parameter.getDisplayText()).join(', ');
  const returnPart = method.isConstructor ? '' : `: ${method.returnType ?? '?'}`;
  return `${sign} ${method.name}(${parameterList})${returnPart}`;
}
