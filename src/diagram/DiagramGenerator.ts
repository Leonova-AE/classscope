import type { UmlModel } from '../model/UmlModel';
import { escapeXmlText } from '../utils/escape';
import type { IDiagramGenerator } from './IDiagramGenerator';
import {
  LAYOUT_CONSTANTS,
  DiagramLayout,
  headerHeight,
  sectionHeight
} from './DiagramLayout';
import type { ClassBoxGeometry, LayoutMemberRow, LayoutResult } from './DiagramLayout';

const SVG_FONT_FAMILY = "Consolas, 'Cascadia Mono', Menlo, 'DejaVu Sans Mono', monospace";
const COLORS = {
  canvas: '#ffffff',
  boxStroke: '#475569',
  boxFill: '#ffffff',
  separator: '#cbd5e1',
  name: '#0f172a',
  row: '#1e293b',
  stereotype: '#b45309',
  edge: '#64748b'
} as const;

/**
 * Генератор UML-диаграммы: преобразует UmlModel в самодостаточную строку SVG.
 *
 * Нотация UML:
 *  - прямоугольник с тремя секциями (имя, атрибуты, методы);
 *  - видимость: «+» public, «-» private, «#» protected;
 *  - наследование — сплошная линия с незакрашенным (белым) треугольником,
 *    направленным к базовому классу;
 *  - абстрактные классы и методы — курсивом, статические члены — подчёркиванием;
 *  - внешний класс помечается стереотипом «внешний класс».
 *
 * Все строки из пользовательского кода экранируются (escapeXmlText); в атрибуты
 * разметки пользовательские данные не попадают (data-class-id — числовой индекс).
 * Стили заданы инлайновыми атрибутами, поэтому SVG корректно открывается вне приложения.
 */
export class DiagramGenerator implements IDiagramGenerator {
  private readonly layout: DiagramLayout;

  constructor(layout: DiagramLayout) {
    this.layout = layout;
  }

  public generate(model: UmlModel): string {
    const layoutResult = this.layout.compute(model);
    return this.render(layoutResult);
  }

  private render(result: LayoutResult): string {
    const lines: string[] = [];
    lines.push(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${result.width}" height="${result.height}" viewBox="0 0 ${result.width} ${result.height}" font-family="${SVG_FONT_FAMILY}">`
    );
    lines.push(this.renderMarkerDefinition());
    lines.push(
      `<rect class="uml-canvas" x="0" y="0" width="${result.width}" height="${result.height}" fill="${COLORS.canvas}"></rect>`
    );
    for (const edge of result.edges) {
      lines.push(this.renderEdge(edge));
    }
    for (const box of result.boxes) {
      lines.push(this.renderClassBox(box));
    }
    lines.push('</svg>');
    return lines.join('\n');
  }

  /** Незакрашенный треугольник генерализации (fill белый, stroke тёмный). */
  private renderMarkerDefinition(): string {
    return [
      '<defs>',
      '<marker id="uml-triangle" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="12" markerHeight="12" orient="auto" markerUnits="userSpaceOnUse">',
      `<path d="M 2 2 L 11 6 L 2 10 Z" fill="#ffffff" stroke="${COLORS.boxStroke}" stroke-width="1.3"></path>`,
      '</marker>',
      '</defs>'
    ].join('\n');
  }

  private renderEdge(edge: LayoutResult['edges'][number]): string {
    const pointsAttribute = edge.points.map((point) => `${point.x},${point.y}`).join(' ');
    return `<polyline class="uml-inheritance" data-from="${edge.fromId}" data-to="${edge.toId}" points="${pointsAttribute}" fill="none" stroke="${COLORS.edge}" stroke-width="1.5" marker-end="url(#uml-triangle)"></polyline>`;
  }

  private renderClassBox(box: ClassBoxGeometry): string {
    const lines: string[] = [];
    const top = headerHeight(box.isExternal);
    const centerX = box.x + Math.round(box.width / 2);

    lines.push(`<g class="uml-class${box.isExternal ? ' uml-external' : ''}" data-class-id="${box.id}">`);
    lines.push(`  <title>${escapeXmlText(box.className)}</title>`);
    lines.push(
      `  <rect class="uml-box" x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="6" fill="${COLORS.boxFill}" stroke="${COLORS.boxStroke}" stroke-width="1.4"></rect>`
    );

    if (box.isExternal) {
      lines.push(
        `  <text class="uml-stereotype" x="${centerX}" y="${box.y + 19}" text-anchor="middle" font-size="${LAYOUT_CONSTANTS.stereotypeFontSize}" fill="${COLORS.stereotype}">«внешний класс»</text>`
      );
    }

    const nameStyle = box.isAbstract ? ' font-style="italic"' : '';
    const nameBaseline = box.y + (box.isExternal ? 40 : 21);
    lines.push(
      `  <text class="uml-name" x="${centerX}" y="${nameBaseline}" text-anchor="middle" font-size="${LAYOUT_CONSTANTS.nameFontSize}" font-weight="bold" fill="${COLORS.name}"${nameStyle}>${escapeXmlText(box.className)}</text>`
    );
    lines.push(
      `  <line class="uml-separator" x1="${box.x}" y1="${box.y + top}" x2="${box.x + box.width}" y2="${box.y + top}" stroke="${COLORS.separator}" stroke-width="1"></line>`
    );

    const attributesTop = box.y + top;
    this.renderMemberRows(lines, box, attributesTop, box.attributeRows, 'uml-attribute');
    const methodsTop = attributesTop + sectionHeight(box.attributeRows.length);
    lines.push(
      `  <line class="uml-separator" x1="${box.x}" y1="${methodsTop}" x2="${box.x + box.width}" y2="${methodsTop}" stroke="${COLORS.separator}" stroke-width="1"></line>`
    );
    this.renderMemberRows(lines, box, methodsTop, box.methodRows, 'uml-method');

    lines.push('</g>');
    return lines.join('\n');
  }

  private renderMemberRows(
    lines: string[],
    box: ClassBoxGeometry,
    sectionTop: number,
    rows: readonly LayoutMemberRow[],
    cssClass: string
  ): void {
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index] as LayoutMemberRow;
      const baseline = sectionTop + LAYOUT_CONSTANTS.compartmentPaddingY + index * LAYOUT_CONSTANTS.rowHeight + 14;
      const styles: string[] = [];
      if (row.isStatic) {
        styles.push(' text-decoration="underline"');
      }
      if (row.isAbstract) {
        styles.push(' font-style="italic"');
      }
      lines.push(
        `  <text class="${cssClass}" x="${box.x + LAYOUT_CONSTANTS.paddingX}" y="${baseline}" font-size="${LAYOUT_CONSTANTS.rowFontSize}" fill="${COLORS.row}"${styles.join('')}>${escapeXmlText(row.text)}</text>`
      );
    }
  }
}
