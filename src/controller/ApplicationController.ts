import type { AnalysisResult, ISourceAnalyzer } from '../analyzer/ISourceAnalyzer';
import { MAX_SOURCE_LENGTH } from '../analyzer/SourceCodeAnalyzer';
import { SourceValidationError } from '../analyzer/SourceValidationError';
import type { IDiagramGenerator } from '../diagram/IDiagramGenerator';
import { formatAttributeText, formatMethodText } from '../diagram/labels';
import { getExampleById } from '../examples/index';
import type { UmlClass } from '../model/UmlClass';
import type { UmlModel } from '../model/UmlModel';
import type { AnalysisStatistics } from '../model/types';
import type { AppView, ClassDetailsData } from '../ui/AppView';
import type { SvgDownloadSink } from '../ui/SvgExporter';

/** Максимальный размер загружаемого файла (байт). */
export const MAX_FILE_SIZE_BYTES = 512 * 1024;

const ZERO_STATISTICS: AnalysisStatistics = {
  classCount: 0,
  attributeCount: 0,
  methodCount: 0,
  relationCount: 0
};

/**
 * Координатор приложения: получает данные от представления, запускает анализ,
 * строит диаграмму, обрабатывает ошибки и передаёт результаты представлению.
 *
 * Компоненты внедряются через конструктор как интерфейсы (ISourceAnalyzer,
 * IDiagramGenerator, AppView, SvgDownloadSink) — композиция и инверсия зависимостей.
 */
export class ApplicationController {
  private lastSvgMarkup: string | null = null;
  private lastModel: UmlModel | null = null;

  constructor(
    private readonly analyzer: ISourceAnalyzer,
    private readonly generator: IDiagramGenerator,
    private readonly view: AppView,
    private readonly svgExporter: SvgDownloadSink
  ) {}

  /** Полный цикл анализа: код -> модель -> SVG -> отображение. */
  public analyze(): void {
    this.view.markDiagramOutdated(false);

    const source = this.view.getEditorValue();
    if (source.trim().length === 0) {
      this.resetToWarning('Введите TypeScript-код или выберите демонстрационный пример.');
      return;
    }
    if (source.length > MAX_SOURCE_LENGTH) {
      this.resetToError(`Исходный код слишком большой: ${source.length} символов (лимит — ${MAX_SOURCE_LENGTH}).`);
      return;
    }

    let result: AnalysisResult;
    try {
      result = this.analyzer.analyze(source);
    } catch (error) {
      console.error('Ошибка анализа исходного кода', error);
      const message =
        error instanceof SourceValidationError
          ? error.message
          : 'Неожиданная ошибка при анализе кода. Подробности — в консоли браузера.';
      this.resetToError(message);
      return;
    }

    this.view.showDiagnostics(result.diagnostics);
    this.view.setStatistics(ZERO_STATISTICS);
    if (result.diagnostics.length > 0) {
      this.lastModel = null;
      this.lastSvgMarkup = null;
      this.view.clearDiagram();
      this.view.showClassDetails(null);
      this.view.showPlaceholder('Анализ не выполнен: исправьте синтаксические ошибки в редакторе.');
      this.view.setStatus('error', `Найдены синтаксические ошибки (${result.diagnostics.length}).`);
      return;
    }

    const model = result.model;
    this.lastModel = model;
    const statistics = model.getStatistics();
    this.view.setStatistics(statistics);

    if (model.isEmpty()) {
      this.lastSvgMarkup = null;
      this.view.clearDiagram();
      this.view.showClassDetails(null);
      this.view.showPlaceholder('Объявления классов не найдены. Убедитесь, что код содержит классы TypeScript.');
      this.view.setStatus('warning', 'Классы не обнаружены.');
      return;
    }

    let svgMarkup: string;
    try {
      svgMarkup = this.generator.generate(model);
    } catch (error) {
      console.error('Ошибка генерации диаграммы', error);
      this.lastSvgMarkup = null;
      this.view.clearDiagram();
      this.view.showClassDetails(null);
      this.view.showPlaceholder('Не удалось построить диаграмму для этого кода.');
      this.view.setStatus('error', 'Ошибка генерации диаграммы.');
      return;
    }

    this.lastSvgMarkup = svgMarkup;
    this.view.renderDiagram(svgMarkup);
    this.view.showClassDetails(null);

    const externalCount = model.getClasses().filter((umlClass) => umlClass.isExternal).length;
    const externalNote = externalCount > 0 ? `, из них внешних — ${externalCount}` : '';
    this.view.setStatus(
      'success',
      `Анализ выполнен: классов — ${statistics.classCount}${externalNote}, связей наследования — ${statistics.relationCount}.`
    );
  }

  /** Загрузка демонстрационного примера по идентификатору. */
  public loadExample(exampleId: string): void {
    const example = getExampleById(exampleId);
    if (example === undefined) {
      this.view.setStatus('error', 'Выбранный пример не найден.');
      return;
    }
    this.view.setEditorValue(example.code);
    this.analyze();
  }

  /** Загрузка локального файла .ts: проверка расширения и размера, чтение, анализ. */
  public async loadFile(file: File): Promise<void> {
    if (!file.name.toLowerCase().endsWith('.ts')) {
      this.view.setStatus('error', 'Поддерживаются только файлы с расширением .ts.');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      this.view.setStatus('error', `Файл слишком большой (максимум — ${MAX_FILE_SIZE_BYTES / 1024} КБ).`);
      return;
    }
    let content: string;
    try {
      content = await file.text();
    } catch {
      this.view.setStatus('error', 'Не удалось прочитать выбранный файл.');
      return;
    }
    if (content.trim().length === 0) {
      this.view.setStatus('warning', 'Выбранный файл пуст.');
      return;
    }
    this.view.setEditorValue(content);
    this.analyze();
  }

  /** Выбор класса на диаграмме: заполнение панели сведений и выделение блока. */
  public selectClass(classId: number): void {
    const umlClass = this.getClassById(classId);
    if (umlClass === undefined) {
      return;
    }
    const details: ClassDetailsData = {
      id: classId,
      name: umlClass.name,
      isExternal: umlClass.isExternal,
      isAbstract: umlClass.isAbstract,
      baseClassName: umlClass.baseClassName,
      startLine: umlClass.startLine,
      startColumn: umlClass.startColumn,
      attributes: umlClass.getAttributes().map((attribute) => ({
        text: formatAttributeText(attribute),
        isStatic: attribute.isStatic,
        isAbstract: false
      })),
      methods: umlClass.getMethods().map((method) => ({
        text: formatMethodText(method),
        isStatic: method.isStatic,
        isAbstract: method.isAbstract
      }))
    };
    this.view.showClassDetails(details);
  }

  /** Переход от выбранного класса к его объявлению в редакторе. */
  public goToSource(classId: number): void {
    const umlClass = this.getClassById(classId);
    if (umlClass === undefined) {
      this.view.setStatus('warning', 'Класс не найден в текущей модели.');
      return;
    }
    if (umlClass.isExternal) {
      this.view.setStatus('warning', `Класс «${umlClass.name}» не объявлен в анализируемом коде.`);
      return;
    }
    this.view.goToSourceLocation(umlClass.startLine, umlClass.startColumn, umlClass.name);
    this.view.setStatus('idle', `Переход к объявлению класса ${umlClass.name}: строка ${umlClass.startLine}.`);
  }

  /** Изменение кода в редакторе: диаграмма помечается устаревшей. */
  public editorChanged(): void {
    this.view.markDiagramOutdated(this.lastSvgMarkup !== null);
  }

  /** Очистка редактора и результата. */
  public clear(): void {
    this.lastModel = null;
    this.lastSvgMarkup = null;
    this.view.setEditorValue('');
    this.view.showDiagnostics([]);
    this.view.setStatistics(ZERO_STATISTICS);
    this.view.clearDiagram();
    this.view.showPlaceholder(
      'Выберите пример, загрузите файл или введите TypeScript-код, затем нажмите «Построить UML-диаграмму».'
    );
    this.view.setStatus('idle', 'Редактор очищен.');
    this.view.showClassDetails(null);
    this.view.markDiagramOutdated(false);
  }

  /** Сохранение текущей диаграммы в SVG-файл. */
  public exportSvg(): void {
    if (this.lastSvgMarkup === null) {
      this.view.setStatus('warning', 'Сначала постройте диаграмму — затем её можно сохранить.');
      return;
    }
    try {
      this.svgExporter.export(this.lastSvgMarkup, 'classscope-uml-diagram.svg');
      this.view.setStatus('success', 'SVG-файл диаграммы сохранён.');
    } catch (error) {
      console.error('Ошибка сохранения SVG', error);
      this.view.setStatus('error', 'Не удалось сохранить SVG-файл.');
    }
  }

  private getClassById(classId: number): UmlClass | undefined {
    return this.lastModel?.getClasses()[classId];
  }

  private resetToWarning(message: string): void {
    this.lastModel = null;
    this.lastSvgMarkup = null;
    this.view.showDiagnostics([]);
    this.view.setStatistics(ZERO_STATISTICS);
    this.view.clearDiagram();
    this.view.showClassDetails(null);
    this.view.showPlaceholder('Диаграмма не построена.');
    this.view.setStatus('warning', message);
  }

  private resetToError(message: string): void {
    this.lastModel = null;
    this.lastSvgMarkup = null;
    this.view.showDiagnostics([]);
    this.view.setStatistics(ZERO_STATISTICS);
    this.view.clearDiagram();
    this.view.showClassDetails(null);
    this.view.showPlaceholder('Диаграмма не построена: операция завершилась ошибкой.');
    this.view.setStatus('error', message);
  }
}
