import ts from 'typescript';
import { UmlAttribute } from '../model/UmlAttribute';
import { UmlClass } from '../model/UmlClass';
import { UmlMethod } from '../model/UmlMethod';
import { UmlModel } from '../model/UmlModel';
import { UmlParameter } from '../model/UmlParameter';
import type { Visibility } from '../model/types';
import type { AnalysisResult, ISourceAnalyzer } from './ISourceAnalyzer';
import type { SyntaxDiagnostic } from './SyntaxDiagnostic';
import { SourceValidationError } from './SourceValidationError';

/** Максимальный допустимый размер анализируемого исходного кода (в символах). */
export const MAX_SOURCE_LENGTH = 300_000;

/**
 * Читает модификаторы узла AST. Свойство `modifiers` есть у всех элементов
 * класса (свойство, метод, конструктор, параметр) и у объявления класса.
 */
function getModifiers(node: ts.Node): readonly ts.Modifier[] | undefined {
  return (node as { modifiers?: readonly ts.Modifier[] }).modifiers;
}

function hasModifierOfKind(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return getModifiers(node)?.some((modifier) => modifier.kind === kind) ?? false;
}

/**
 * Статический анализатор исходного кода TypeScript на основе Compiler API.
 *
 * Код разбирается в AST (ts.createSourceFile), объявления классов и их членов
 * извлекаются обходом дерева. Код пользователя никогда не выполняется:
 * запрещены eval, new Function и любые механизмы динамического запуска.
 * Анализ детерминирован: одинаковый вход даёт одинаковую модель.
 */
export class SourceCodeAnalyzer implements ISourceAnalyzer {
  public analyze(sourceCode: string): AnalysisResult {
    if (sourceCode.length > MAX_SOURCE_LENGTH) {
      throw new SourceValidationError(
        `Исходный код слишком большой: ${sourceCode.length} символов (лимит — ${MAX_SOURCE_LENGTH}).`
      );
    }

    const sourceFile = ts.createSourceFile('input.ts', sourceCode, ts.ScriptTarget.Latest, true);

    const diagnostics = this.collectSyntaxDiagnostics(sourceFile);
    const model = new UmlModel();
    this.collectClasses(sourceFile, model);
    this.addExternalBaseClasses(model);

    return { model, diagnostics };
  }

  /** Синтаксические диагностики после разбора AST (только разбор, без проверки типов). */
  private collectSyntaxDiagnostics(sourceFile: ts.SourceFile): SyntaxDiagnostic[] {
    const parseDiagnostics =
      (sourceFile as ts.SourceFile & { parseDiagnostics?: readonly ts.Diagnostic[] }).parseDiagnostics ?? [];
    return parseDiagnostics.map((diagnostic) => {
      const position = sourceFile.getLineAndCharacterOfPosition(diagnostic.start ?? 0);
      return {
        line: position.line + 1,
        column: position.character + 1,
        message: ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')
      };
    });
  }

  /** Обход AST: собирает объявления классов в порядке их появления в коде. */
  private collectClasses(node: ts.Node, model: UmlModel): void {
    const visit = (current: ts.Node): void => {
      if (ts.isClassDeclaration(current)) {
        this.collectClass(current, node as ts.SourceFile, model);
      }
      ts.forEachChild(current, visit);
    };
    visit(node);
  }

  private collectClass(node: ts.ClassDeclaration, sourceFile: ts.SourceFile, model: UmlModel): void {
    const name = node.name?.text ?? '(unnamed)';
    const isAbstract = hasModifierOfKind(node, ts.SyntaxKind.AbstractKeyword);
    const start = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));

    const umlClass = new UmlClass(
      name,
      false,
      isAbstract,
      this.getBaseClassName(node, sourceFile),
      start.line + 1,
      start.character + 1
    );

    for (const member of node.members) {
      this.collectMember(member, umlClass, sourceFile);
    }

    model.addClass(umlClass);
  }

  /** Имя непосредственного базового класса из конструкции extends (implements наследованием не считается). */
  private getBaseClassName(node: ts.ClassDeclaration, sourceFile: ts.SourceFile): string | null {
    const extendsClause = node.heritageClauses?.find((clause) => clause.token === ts.SyntaxKind.ExtendsKeyword);
    const firstType = extendsClause?.types[0];
    return firstType ? firstType.expression.getText(sourceFile) : null;
  }

  private collectMember(member: ts.ClassElement, umlClass: UmlClass, sourceFile: ts.SourceFile): void {
    if (ts.isPropertyDeclaration(member)) {
      umlClass.addAttribute(
        new UmlAttribute(
          member.name.getText(sourceFile),
          member.type?.getText(sourceFile) ?? null,
          this.getVisibility(member),
          hasModifierOfKind(member, ts.SyntaxKind.StaticKeyword),
          hasModifierOfKind(member, ts.SyntaxKind.ReadonlyKeyword)
        )
      );
      return;
    }

    if (ts.isMethodDeclaration(member)) {
      umlClass.addMethod(
        new UmlMethod(
          member.name.getText(sourceFile),
          this.buildParameters(member.parameters, sourceFile),
          member.type?.getText(sourceFile) ?? null,
          this.getVisibility(member),
          hasModifierOfKind(member, ts.SyntaxKind.StaticKeyword),
          hasModifierOfKind(member, ts.SyntaxKind.AbstractKeyword)
        )
      );
      return;
    }

    if (ts.isConstructorDeclaration(member)) {
      umlClass.addMethod(
        new UmlMethod(
          'constructor',
          this.buildParameters(member.parameters, sourceFile),
          null,
          'public',
          false,
          false,
          true
        )
      );
      // Параметры конструктора с модификаторами (private x: string) объявляют атрибуты класса.
      for (const parameter of member.parameters) {
        const modifiers = getModifiers(parameter);
        if (modifiers !== undefined && modifiers.length > 0) {
          umlClass.addAttribute(
            new UmlAttribute(
              parameter.name.getText(sourceFile),
              parameter.type?.getText(sourceFile) ?? null,
              this.getVisibility(parameter),
              false,
              hasModifierOfKind(parameter, ts.SyntaxKind.ReadonlyKeyword)
            )
          );
        }
      }
      return;
    }

    if (ts.isGetAccessorDeclaration(member)) {
      umlClass.addMethod(
        new UmlMethod(
          `get ${member.name.getText(sourceFile)}`,
          [],
          member.type?.getText(sourceFile) ?? null,
          this.getVisibility(member),
          hasModifierOfKind(member, ts.SyntaxKind.StaticKeyword)
        )
      );
      return;
    }

    if (ts.isSetAccessorDeclaration(member)) {
      umlClass.addMethod(
        new UmlMethod(
          `set ${member.name.getText(sourceFile)}`,
          this.buildParameters(member.parameters, sourceFile),
          null,
          this.getVisibility(member),
          hasModifierOfKind(member, ts.SyntaxKind.StaticKeyword)
        )
      );
      return;
    }

    // Индексаторы, статические блоки инициализации и прочие элементы не включаются в модель.
  }

  private buildParameters(
    parameters: readonly ts.ParameterDeclaration[],
    sourceFile: ts.SourceFile
  ): UmlParameter[] {
    return parameters.map(
      (parameter) =>
        new UmlParameter(
          parameter.name.getText(sourceFile),
          parameter.type?.getText(sourceFile) ?? null,
          parameter.questionToken !== undefined || parameter.initializer !== undefined
        )
    );
  }

  private getVisibility(node: ts.Node): Visibility {
    if (hasModifierOfKind(node, ts.SyntaxKind.PrivateKeyword)) {
      return 'private';
    }
    if (hasModifierOfKind(node, ts.SyntaxKind.ProtectedKeyword)) {
      return 'protected';
    }
    return 'public';
  }

  /**
   * Добавляет узлы внешних классов: базовые классы, отсутствующие в анализируемом
   * файле. Внешнему классу не приписываются никакие члены и позиция в коде.
   */
  private addExternalBaseClasses(model: UmlModel): void {
    for (const relation of model.getInheritanceRelations()) {
      if (model.findClassByName(relation.baseName) === undefined) {
        model.addClass(new UmlClass(relation.baseName, true, false, null, 0, 0));
      }
    }
  }
}
