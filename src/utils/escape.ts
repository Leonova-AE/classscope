/**
 * Экранирование специальных символов XML/SVG.
 * Применяется ко ВСЕМ строкам, пришедшим из пользовательского кода
 * (имена классов, атрибутов, методов, типов), прежде чем они попадут
 * в текстовые узлы SVG. Это исключает внедрение разметки и скриптов.
 */
export function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
