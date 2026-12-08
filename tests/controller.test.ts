import { describe, expect, it } from 'vitest';
import { SourceCodeAnalyzer } from '../src/analyzer/SourceCodeAnalyzer';
import type { AnalysisResult, ISourceAnalyzer } from '../src/analyzer/ISourceAnalyzer';
import { SourceValidationError } from '../src/analyzer/SourceValidationError';
import type { SyntaxDiagnostic } from '../src/analyzer/SyntaxDiagnostic';
import { ApplicationController, MAX_FILE_SIZE_BYTES } from '../src/controller/ApplicationController';
import type { IDiagramGenerator } from '../src/diagram/IDiagramGenerator';
import type { UmlModel } from '../src/model/UmlModel';
import type { AnalysisStatistics } from '../src/model/types';
import type { AppStatusKind, AppView, ClassDetailsData } from '../src/ui/AppView';
import type { SvgDownloadSink } from '../src/ui/SvgExporter';

/* ---------- Подменные реализации (полиморфизм через интерфейсы) ---------- */

const zeroStatistics: AnalysisStatistics = { classCount: 0, attributeCount: 0, methodCount: 0, relationCount: 0 };

class FakeAnalyzer implements ISourceAnalyzer {
  public calls = 0;
  constructor(
    private readonly result?: AnalysisResult,
    private readonly error?: Error
  ) {}
  public analyze(_sourceCode: string): AnalysisResult {
    this.calls += 1;
    if (this.error !== undefined) {
      throw this.error;
    }
    return this.result as AnalysisResult;
  }
}

class FakeGenerator implements IDiagramGenerator {
  public calls: UmlModel[] = [];
  public generate(model: UmlModel): string {
    this.calls.push(model);
    return '<svg xmlns="http://www.w3.org/2000/svg"><rect class="uml-box"/></svg>';
  }
}

class FakeView implements AppView {
  public editorValue = '';
  public statuses: Array<{ kind: AppStatusKind; message: string }> = [];
  public renderedSvg: string | null = null;
  public clearedDiagram = 0;
  public placeholders: string[] = [];
  public statistics: AnalysisStatistics | null = null;
  public diagnostics: readonly SyntaxDiagnostic[] | null = null;
  public details: ClassDetailsData | null = null;
  public outdated: boolean | null = null;
  public goToCalls: Array<{ line: number; column: number; text: string }> = [];

  public getEditorValue(): string {
    return this.editorValue;
  }
  public setEditorValue(code: string): void {
    this.editorValue = code;
  }
  public goToSourceLocation(line: number, column: number, highlightText: string): void {
    this.goToCalls.push({ line, column, text: highlightText });
  }
  public showDiagnostics(diagnostics: readonly SyntaxDiagnostic[]): void {
    this.diagnostics = diagnostics;
  }
  public setStatistics(statistics: AnalysisStatistics): void {
    this.statistics = statistics;
  }
  public setStatus(kind: AppStatusKind, message: string): void {
    this.statuses.push({ kind, message });
  }
  public renderDiagram(svgMarkup: string): void {
    this.renderedSvg = svgMarkup;
  }
  public clearDiagram(): void {
    this.clearedDiagram += 1;
    this.renderedSvg = null;
  }
  public showPlaceholder(message: string): void {
    this.placeholders.push(message);
  }
  public showClassDetails(details: ClassDetailsData | null): void {
    this.details = details;
  }
  public highlightClass(_classId: number | null): void {
    // не используется в проверках контроллера
  }
  public markDiagramOutdated(outdated: boolean): void {
    this.outdated = outdated;
  }
  public lastStatus(): { kind: AppStatusKind; message: string } {
    return this.statuses[this.statuses.length - 1] as { kind: AppStatusKind; message: string };
  }
}

class FakeExporter implements SvgDownloadSink {
  public exported: string[] = [];
  public export(svgMarkup: string, _fileName: string): void {
    this.exported.push(svgMarkup);
  }
}

/* ---------- Фабрики контроллера ---------- */

function makeController(options?: { analyzer?: ISourceAnalyzer; generator?: IDiagramGenerator; view?: FakeView; exporter?: FakeExporter }) {
  const view = options?.view ?? new FakeView();
  const analyzerCounter = new FakeAnalyzer();
  const analyzer = options?.analyzer ?? analyzerCounter;
  const fakeGenerator = new FakeGenerator();
  const generator = options?.generator ?? fakeGenerator;
  const exporter = options?.exporter ?? new FakeExporter();
  const controller = new ApplicationController(analyzer, generator, view, exporter);
  return { controller, view, analyzer, analyzerCounter, generator, fakeGenerator, exporter };
}

function validResult(): AnalysisResult {
  return new SourceCodeAnalyzer().analyze('class User { name: string; getName(): string { return this.name; } }');
}

describe('ApplicationController — успешный анализ', () => {
  it('успешный путь: диаграмма отображается, статистика и статус заданы', () => {
    const { controller, view, fakeGenerator } = makeController({ analyzer: new FakeAnalyzer(validResult()) });
    view.editorValue = 'class User { }';
    controller.analyze();

    expect(fakeGenerator.calls).toHaveLength(1);
    expect(view.renderedSvg).toContain('<svg');
    expect(view.statistics).toEqual({ classCount: 1, attributeCount: 1, methodCount: 1, relationCount: 0 });
    expect(view.lastStatus().kind).toBe('success');
    expect(view.diagnostics).toHaveLength(0);
  });

  it('статистика корректна для модели с наследованием', () => {
    const { controller, view } = makeController({
      analyzer: new FakeAnalyzer(new SourceCodeAnalyzer().analyze('class Animal { } class Dog extends Animal { tail: boolean; bark(): void; }'))
    });
    view.editorValue = 'code';
    controller.analyze();
    expect(view.statistics).toEqual({ classCount: 2, attributeCount: 1, methodCount: 1, relationCount: 1 });
  });

  it('после успешного анализа диаграмма не помечена устаревшей', () => {
    const { controller, view } = makeController({ analyzer: new FakeAnalyzer(validResult()) });
    view.editorValue = 'class User { }';
    controller.analyze();
    expect(view.outdated).toBe(false);
  });
});

describe('ApplicationController — обработка ошибок', () => {
  it('пустой ввод: предупреждение, анализатор не вызывается', () => {
    const { controller, view, analyzerCounter } = makeController();
    view.editorValue = '   ';
    controller.analyze();
    expect(analyzerCounter.calls).toBe(0);
    expect(view.lastStatus().kind).toBe('warning');
    expect(view.renderedSvg).toBeNull();
  });

  it('слишком большой ввод: ошибка, анализатор не вызывается', () => {
    const { controller, view, analyzerCounter } = makeController();
    view.editorValue = 'x'.repeat(300_001);
    controller.analyze();
    expect(analyzerCounter.calls).toBe(0);
    expect(view.lastStatus().kind).toBe('error');
    expect(view.renderedSvg).toBeNull();
  });

  it('SourceValidationError превращается в понятное сообщение об ошибке', () => {
    const { controller, view } = makeController({
      analyzer: new FakeAnalyzer(undefined, new SourceValidationError('Исходный код слишком большой.'))
    });
    view.editorValue = 'class A { }';
    controller.analyze();
    expect(view.lastStatus().kind).toBe('error');
    expect(view.lastStatus().message).toBe('Исходный код слишком большой.');
    expect(view.renderedSvg).toBeNull();
  });

  it('неожиданное исключение анализатора не ломает приложение', () => {
    const { controller, view } = makeController({
      analyzer: new FakeAnalyzer(undefined, new TypeError('unexpected'))
    });
    view.editorValue = 'class A { }';
    controller.analyze();
    expect(view.lastStatus().kind).toBe('error');
    expect(view.renderedSvg).toBeNull();
  });

  it('синтаксические ошибки: диагностика отображается, старая диаграмма убирается', () => {
    const { view } = makeController();
    // Сначала успешный анализ, чтобы «старая диаграмма» существовала.
    const analyzerWithResult = new FakeAnalyzer(validResult());
    const controller2 = new ApplicationController(analyzerWithResult, new FakeGenerator(), view, new FakeExporter());
    view.editorValue = 'ok';
    controller2.analyze();
    expect(view.renderedSvg).not.toBeNull();

    // Теперь анализ кода с синтаксической ошибкой через реальный анализатор.
    const failingAnalyzer = new SourceCodeAnalyzer();
    const trackedGenerator = new FakeGenerator();
    const controller3 = new ApplicationController(failingAnalyzer, trackedGenerator, view, new FakeExporter());
    view.editorValue = 'class A {\n  x: = 1;\n}';
    controller3.analyze();

    expect(trackedGenerator.calls).toHaveLength(0);
    expect(view.renderedSvg).toBeNull();
    expect(view.diagnostics!.length).toBeGreaterThan(0);
    expect(view.lastStatus().kind).toBe('error');
    expect(view.placeholders.length).toBeGreaterThan(0);
  });

  it('модель без классов: предупреждение, диаграмма не строится', () => {
    const { controller, view, fakeGenerator } = makeController({
      analyzer: new FakeAnalyzer(new SourceCodeAnalyzer().analyze('const x: number = 1;'))
    });
    view.editorValue = 'const x: number = 1;';
    controller.analyze();
    expect(fakeGenerator.calls).toHaveLength(0);
    expect(view.renderedSvg).toBeNull();
    expect(view.lastStatus().kind).toBe('warning');
    expect(view.statistics).toEqual(zeroStatistics);
  });

  it('ошибка генератора обрабатывается как состояние «ошибка генерации»', () => {
    const failingGenerator: IDiagramGenerator = {
      generate(): string {
        throw new Error('layout failed');
      }
    };
    const { controller, view } = makeController({
      analyzer: new FakeAnalyzer(validResult()),
      generator: failingGenerator
    });
    view.editorValue = 'class A { }';
    controller.analyze();
    expect(view.lastStatus().kind).toBe('error');
    expect(view.renderedSvg).toBeNull();
  });
});

describe('ApplicationController — взаимодействие с пользователем', () => {
  it('выбор класса заполняет панель сведений точными данными', () => {
    const { controller, view } = makeController({
      analyzer: new FakeAnalyzer(new SourceCodeAnalyzer().analyze('class User { name: string; private age: number; getName(): string { } }'))
    });
    view.editorValue = 'class User { }';
    controller.analyze();
    controller.selectClass(0);

    expect(view.details).not.toBeNull();
    expect(view.details?.name).toBe('User');
    expect(view.details?.attributes.map((attribute) => attribute.text)).toEqual(['+ name: string', '- age: number']);
    expect(view.details?.methods.map((method) => method.text)).toEqual(['+ getName(): string']);
    expect(view.details?.startLine).toBe(1);
  });

  it('переход к исходному коду передаёт строку, столбец и длину имени', () => {
    const { controller, view } = makeController({
      analyzer: new FakeAnalyzer(
        new SourceCodeAnalyzer().analyze('class Outer { value: number; }\n\nfunction make() {\n  class Inner { tag: string; }\n  return new Inner();\n}')
      )
    });
    view.editorValue = 'code';
    controller.analyze();
    controller.selectClass(1); // Inner — строка 4, столбец 3
    expect(view.details?.name).toBe('Inner');
    controller.goToSource(1);
    expect(view.goToCalls).toEqual([{ line: 4, column: 3, text: 'Inner' }]);
  });

  it('переход к внешнему классу предупреждает, что его нет в коде', () => {
    const { controller, view } = makeController({
      analyzer: new FakeAnalyzer(new SourceCodeAnalyzer().analyze('class Car extends Vehicle { }'))
    });
    view.editorValue = 'code';
    controller.analyze();
    const vehicleId = 1;
    controller.goToSource(vehicleId);
    expect(view.lastStatus().kind).toBe('warning');
    expect(view.goToCalls).toHaveLength(0);
  });

  it('изменение кода помечает диаграмму устаревшей', () => {
    const { controller, view } = makeController({ analyzer: new FakeAnalyzer(validResult()) });
    view.editorValue = 'class User { }';
    controller.analyze();
    expect(view.outdated).toBe(false);
    controller.editorChanged();
    expect(view.outdated).toBe(true);
  });

  it('очистка сбрасывает редактор, статистику и диаграмму', () => {
    const { controller, view } = makeController({ analyzer: new FakeAnalyzer(validResult()) });
    view.editorValue = 'class User { }';
    controller.analyze();
    controller.clear();
    expect(view.editorValue).toBe('');
    expect(view.renderedSvg).toBeNull();
    expect(view.statistics).toEqual(zeroStatistics);
    expect(view.lastStatus().kind).toBe('idle');
    expect(view.outdated).toBe(false);
  });

  it('экспорт без построенной диаграммы даёт предупреждение', () => {
    const { controller, view, exporter } = makeController();
    controller.exportSvg();
    expect(exporter.exported).toHaveLength(0);
    expect(view.lastStatus().kind).toBe('warning');
  });

  it('экспорт построенной диаграммы передаёт SVG в загрузчик', () => {
    const { controller, view, exporter } = makeController({ analyzer: new FakeAnalyzer(validResult()) });
    view.editorValue = 'class User { }';
    controller.analyze();
    controller.exportSvg();
    expect(exporter.exported).toHaveLength(1);
    expect(exporter.exported[0]).toBe(view.renderedSvg);
  });

  it('загрузка файла не .ts отклоняется по расширению', async () => {
    const { controller, view } = makeController();
    const file = { name: 'notes.txt', size: 10, text: async () => 'class A { }' } as unknown as File;
    await controller.loadFile(file);
    expect(view.editorValue).toBe('');
    expect(view.lastStatus().kind).toBe('error');
    expect(view.lastStatus().message).toContain('.ts');
  });

  it('загрузка слишком большого файла отклоняется по размеру', async () => {
    const { controller, view } = makeController();
    const file = { name: 'big.ts', size: MAX_FILE_SIZE_BYTES + 1, text: async () => '' } as unknown as File;
    await controller.loadFile(file);
    expect(view.editorValue).toBe('');
    expect(view.lastStatus().kind).toBe('error');
    expect(view.lastStatus().message).toContain('большой');
  });

  it('успешная загрузка файла заполняет редактор и запускает анализ', async () => {
    const { controller, view, fakeGenerator } = makeController({ analyzer: new SourceCodeAnalyzer() });
    const file = { name: 'ok.ts', size: 12, text: async () => 'class FromFile { value: number; }' } as unknown as File;
    await controller.loadFile(file);
    expect(view.editorValue).toBe('class FromFile { value: number; }');
    expect(fakeGenerator.calls).toHaveLength(1);
    expect(view.lastStatus().kind).toBe('success');
  });

  it('пустой файл даёт предупреждение и не запускает анализ', async () => {
    const { controller, view, analyzerCounter } = makeController();
    const file = { name: 'empty.ts', size: 0, text: async () => '   ' } as unknown as File;
    await controller.loadFile(file);
    expect(analyzerCounter.calls).toBe(0);
    expect(view.lastStatus().kind).toBe('warning');
  });
});
