import type { UmlClass } from '../model/UmlClass';
import type { UmlModel } from '../model/UmlModel';
import { formatAttributeText, formatMethodText } from './labels';

/**
 * Расчёт компоновки UML-диаграммы: размеры блоков, координаты и линии наследования.
 *
 * Правила компоновки:
 *  - базовые классы располагаются выше производных (уровень = расстояние от корня);
 *  - классы одной иерархии образуют дерево: производные располагаются под базовым,
 *    независимые классы группируются в ряд;
 *  - блоки не пересекаются: ширина поддерева учитывает суммарную ширину потомков;
 *  - размеры блока рассчитываются по количеству членов и ширине подписей;
 *  - длинные подписи усекаются, текст не выходит за границы блоков;
 *  - результат детерминирован (порядок обхода — порядок объявлений в коде).
 *
 * Метрики текста оцениваются консервативно по ширине символа моноширинного шрифта,
 * чтобы компоновка работала одинаково в браузере и в тестах (без DOM-измерений).
 */

export interface LayoutPoint {
  readonly x: number;
  readonly y: number;
}

export interface LayoutMemberRow {
  readonly text: string;
  readonly isStatic: boolean;
  readonly isAbstract: boolean;
}

export interface ClassBoxGeometry {
  readonly id: number;
  readonly className: string;
  readonly isExternal: boolean;
  readonly isAbstract: boolean;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly attributeRows: readonly LayoutMemberRow[];
  readonly methodRows: readonly LayoutMemberRow[];
}

export interface LayoutEdge {
  /** Индекс производного класса (линия выходит из его верхней грани). */
  readonly fromId: number;
  /** Индекс базового класса (стрелка указывает на его нижнюю грань). */
  readonly toId: number;
  /** Точки ломаной линии (от производного к базовому). */
  readonly points: readonly LayoutPoint[];
}

export interface LayoutResult {
  readonly boxes: readonly ClassBoxGeometry[];
  readonly edges: readonly LayoutEdge[];
  readonly width: number;
  readonly height: number;
}

/** Геометрические константы компоновки (общие для компоновщика и генератора SVG). */
export const LAYOUT_CONSTANTS = {
  margin: 40,
  rowGap: 64,
  siblingGap: 28,
  paddingX: 14,
  rowHeight: 20,
  compartmentPaddingY: 8,
  headerHeight: 32,
  externalHeaderHeight: 48,
  minBoxWidth: 200,
  maxTextWidth: 300,
  nameFontSize: 14,
  rowFontSize: 13,
  stereotypeFontSize: 11
} as const;

/** Оценка ширины строки моноширинным шрифтом с запасом (текст гарантированно помещается). */
export function estimateTextWidth(text: string, fontSize: number): number {
  const perChar = fontSize * 0.62;
  return Math.round(text.length * perChar);
}

function truncateToWidth(text: string, fontSize: number, maxWidth: number): string {
  const maxChars = Math.floor(maxWidth / (fontSize * 0.62));
  if (text.length <= maxChars) {
    return text;
  }
  return `${text.slice(0, Math.max(maxChars - 1, 1))}…`;
}

/** Высота секции (атрибуты или методы) с учётом внутренних отступов. */
export function sectionHeight(memberCount: number): number {
  return memberCount * LAYOUT_CONSTANTS.rowHeight + LAYOUT_CONSTANTS.compartmentPaddingY * 2;
}

/** Высота заголовка блока класса (у внешнего класса выше — там пометка «внешний класс»). */
export function headerHeight(isExternal: boolean): number {
  return isExternal ? LAYOUT_CONSTANTS.externalHeaderHeight : LAYOUT_CONSTANTS.headerHeight;
}

export class DiagramLayout {
  public compute(model: UmlModel): LayoutResult {
    const classes = model.getClasses();
    const count = classes.length;
    const margin = LAYOUT_CONSTANTS.margin;

    if (count === 0) {
      return { boxes: [], edges: [], width: margin * 2, height: margin * 2 };
    }

    // 1. Подписи и размеры каждого блока.
    const widths: number[] = [];
    const heights: number[] = [];
    const attributeRows: LayoutMemberRow[][] = [];
    const methodRows: LayoutMemberRow[][] = [];

    for (let index = 0; index < count; index++) {
      const umlClass = classes[index] as UmlClass;
      const attrs = umlClass.getAttributes().map(
        (attribute): LayoutMemberRow => ({
          text: truncateToWidth(formatAttributeText(attribute), LAYOUT_CONSTANTS.rowFontSize, LAYOUT_CONSTANTS.maxTextWidth),
          isStatic: attribute.isStatic,
          isAbstract: false
        })
      );
      const methods = umlClass.getMethods().map(
        (method): LayoutMemberRow => ({
          text: truncateToWidth(formatMethodText(method), LAYOUT_CONSTANTS.rowFontSize, LAYOUT_CONSTANTS.maxTextWidth),
          isStatic: method.isStatic,
          isAbstract: method.isAbstract
        })
      );
      attributeRows.push(attrs);
      methodRows.push(methods);

      const displayName = truncateToWidth(umlClass.name, LAYOUT_CONSTANTS.nameFontSize, LAYOUT_CONSTANTS.maxTextWidth);
      const stereotypeWidth = umlClass.isExternal ? estimateTextWidth('«внешний класс»', LAYOUT_CONSTANTS.stereotypeFontSize) : 0;
      const rowWidths = [...attrs, ...methods].map((row) => estimateTextWidth(row.text, LAYOUT_CONSTANTS.rowFontSize));
      const textWidth = Math.max(
        estimateTextWidth(displayName, LAYOUT_CONSTANTS.nameFontSize),
        stereotypeWidth,
        ...(rowWidths.length > 0 ? rowWidths : [0])
      );
      widths.push(Math.max(LAYOUT_CONSTANTS.minBoxWidth, textWidth + LAYOUT_CONSTANTS.paddingX * 2));
      heights.push(
        headerHeight(umlClass.isExternal) + sectionHeight(attrs.length) + sectionHeight(methods.length)
      );
    }

    // 2. Связи «производный -> базовый» по индексам (первое вхождение имени).
    const parentIndex: number[] = new Array<number>(count).fill(-1);
    for (let index = 0; index < count; index++) {
      const baseName = (classes[index] as UmlClass).baseClassName;
      if (baseName === null) {
        continue;
      }
      const baseIdx = classes.findIndex((umlClass) => umlClass.name === baseName);
      if (baseIdx !== -1) {
        parentIndex[index] = baseIdx;
      }
    }
    const children: number[][] = Array.from({ length: count }, () => []);
    for (let index = 0; index < count; index++) {
      if (parentIndex[index] !== -1) {
        (children[parentIndex[index]] as number[]).push(index);
      }
    }

    // 3. Глубина каждого класса (с защитой от циклов в данных).
    const depthCache: Array<number | null> = new Array<number | null>(count).fill(null);
    const computeDepth = (index: number, visiting: Set<number>): number => {
      const cached = depthCache[index];
      if (cached !== null) {
        return cached;
      }
      if (visiting.has(index)) {
        return 0;
      }
      if (parentIndex[index] === -1) {
        depthCache[index] = 0;
        return 0;
      }
      visiting.add(index);
      const value = computeDepth(parentIndex[index] as number, visiting) + 1;
      visiting.delete(index);
      depthCache[index] = value;
      return value;
    };
    const depth: number[] = new Array<number>(count).fill(0);
    for (let index = 0; index < count; index++) {
      depth[index] = computeDepth(index, new Set());
    }

    // 4. Ширина поддеревьев и X-координаты (упорядоченное дерево: потомки под родителем).
    const subtreeWidth: number[] = new Array<number>(count).fill(0);
    const computeSubtreeWidth = (index: number): number => {
      const own = widths[index] as number;
      const kids = children[index] as number[];
      let total = 0;
      for (const child of kids) {
        total += computeSubtreeWidth(child);
      }
      if (kids.length > 0) {
        total += LAYOUT_CONSTANTS.siblingGap * (kids.length - 1);
      }
      const result = Math.max(own, total);
      subtreeWidth[index] = result;
      return result;
    };

    const xs: number[] = new Array<number>(count).fill(0);
    const assigned: boolean[] = new Array<boolean>(count).fill(false);
    const markAssigned = (index: number): void => {
      assigned[index] = true;
      for (const child of children[index] as number[]) {
        markAssigned(child);
      }
    };
    const assignX = (index: number, startX: number): void => {
      const kids = children[index] as number[];
      const own = widths[index] as number;
      if (kids.length === 0) {
        xs[index] = startX;
        return;
      }
      let total = 0;
      for (const child of kids) {
        total += subtreeWidth[child] as number;
      }
      total += LAYOUT_CONSTANTS.siblingGap * (kids.length - 1);
      let cursor: number;
      if (own >= total) {
        xs[index] = startX;
        cursor = startX + (own - total) / 2;
      } else {
        cursor = startX;
        xs[index] = startX + (total - own) / 2;
      }
      for (const child of kids) {
        assignX(child, cursor);
        cursor += (subtreeWidth[child] as number) + LAYOUT_CONSTANTS.siblingGap;
      }
    };

    let cursor = margin;
    for (let index = 0; index < count; index++) {
      if (parentIndex[index] !== -1) {
        continue;
      }
      const width = computeSubtreeWidth(index);
      assignX(index, cursor);
      markAssigned(index);
      cursor += width + LAYOUT_CONSTANTS.siblingGap;
    }
    // Страховка: классы в цикле наследования, не вошедшие ни в одно дерево.
    for (let index = 0; index < count; index++) {
      if (!assigned[index]) {
        xs[index] = cursor;
        cursor += (widths[index] as number) + LAYOUT_CONSTANTS.siblingGap;
      }
    }

    // 5. Y-координаты по уровням: базовые классы выше производных.
    const maxDepth = depth.reduce((max, value) => Math.max(max, value), 0);
    const rowHeights: number[] = new Array<number>(maxDepth + 1).fill(0);
    for (let index = 0; index < count; index++) {
      rowHeights[depth[index] as number] = Math.max(rowHeights[depth[index] as number], heights[index] as number);
    }
    const rowY: number[] = new Array<number>(maxDepth + 1).fill(0);
    rowY[0] = margin;
    for (let level = 1; level <= maxDepth; level++) {
      rowY[level] = (rowY[level - 1] as number) + (rowHeights[level - 1] as number) + LAYOUT_CONSTANTS.rowGap;
    }
    const ys: number[] = new Array<number>(count).fill(0);
    for (let index = 0; index < count; index++) {
      ys[index] = rowY[depth[index] as number] as number;
    }

    // 6. Сборка блоков (id совпадает с индексом класса в модели).
    const boxes: ClassBoxGeometry[] = [];
    for (let index = 0; index < count; index++) {
      const umlClass = classes[index] as UmlClass;
      boxes.push({
        id: index,
        className: umlClass.name,
        isExternal: umlClass.isExternal,
        isAbstract: umlClass.isAbstract,
        x: Math.round(xs[index] as number),
        y: Math.round(ys[index] as number),
        width: Math.round(widths[index] as number),
        height: Math.round(heights[index] as number),
        attributeRows: attributeRows[index] as LayoutMemberRow[],
        methodRows: methodRows[index] as LayoutMemberRow[]
      });
    }

    // 7. Линии наследования: из верхней грани производного к нижней грани базового.
    const edges: LayoutEdge[] = [];
    for (let childIdx = 0; childIdx < count; childIdx++) {
      const parentIdx = parentIndex[childIdx];
      if (parentIdx === -1) {
        continue;
      }
      const siblings = children[parentIdx] as number[];
      const position = siblings.indexOf(childIdx);
      const parent = boxes[parentIdx] as ClassBoxGeometry;
      const child = boxes[childIdx] as ClassBoxGeometry;
      const landX = Math.round(parent.x + (parent.width * (position + 1)) / (siblings.length + 1));
      const landY = parent.y + parent.height;
      const startX = Math.round(child.x + child.width / 2);
      const startY = child.y;

      const points: LayoutPoint[] =
        startY >= landY
          ? [
              { x: startX, y: startY },
              { x: startX, y: Math.round(landY + LAYOUT_CONSTANTS.rowGap / 2) },
              { x: landX, y: Math.round(landY + LAYOUT_CONSTANTS.rowGap / 2) },
              { x: landX, y: landY }
            ]
          : [
              { x: startX, y: startY },
              { x: landX, y: landY }
            ];

      const deduplicated: LayoutPoint[] = [];
      for (const point of points) {
        const previous = deduplicated[deduplicated.length - 1];
        if (!previous || previous.x !== point.x || previous.y !== point.y) {
          deduplicated.push(point);
        }
      }
      edges.push({ fromId: childIdx, toId: parentIdx, points: deduplicated });
    }

    // 8. Размер холста.
    let canvasWidth = 0;
    let canvasHeight = 0;
    for (const box of boxes) {
      canvasWidth = Math.max(canvasWidth, box.x + box.width);
      canvasHeight = Math.max(canvasHeight, box.y + box.height);
    }

    return {
      boxes,
      edges,
      width: canvasWidth + margin,
      height: canvasHeight + margin
    };
  }
}
