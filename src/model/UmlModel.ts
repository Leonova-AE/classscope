import type { UmlClass } from './UmlClass';
import type { AnalysisStatistics, InheritanceRelation } from './types';

/**
 * UML-модель: коллекция обнаруженных классов (включая внешние базовые классы)
 * и извлекаемые из неё связи наследования.
 */
export class UmlModel {
  private readonly classes: UmlClass[] = [];

  public addClass(umlClass: UmlClass): void {
    this.classes.push(umlClass);
  }

  public getClasses(): readonly UmlClass[] {
    return this.classes;
  }

  /** Возвращает первый класс с заданным именем (порядок — порядок обнаружения). */
  public findClassByName(name: string): UmlClass | undefined {
    return this.classes.find((umlClass) => umlClass.name === name);
  }

  /** Все непосредственные связи наследования, обнаруженные в коде. */
  public getInheritanceRelations(): InheritanceRelation[] {
    return this.classes
      .filter((umlClass) => umlClass.baseClassName !== null)
      .map((umlClass) => ({ derivedName: umlClass.name, baseName: umlClass.baseClassName as string }));
  }

  public getStatistics(): AnalysisStatistics {
    const relationCount = this.getInheritanceRelations().length;
    const attributeCount = this.classes.reduce((sum, umlClass) => sum + umlClass.getAttributeCount(), 0);
    const methodCount = this.classes.reduce((sum, umlClass) => sum + umlClass.getMethodCount(), 0);
    return {
      classCount: this.classes.length,
      attributeCount,
      methodCount,
      relationCount
    };
  }

  public isEmpty(): boolean {
    return this.classes.length === 0;
  }
}
