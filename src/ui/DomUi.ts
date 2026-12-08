import type { SyntaxDiagnostic } from '../analyzer/SyntaxDiagnostic';
import type { ApplicationController } from '../controller/ApplicationController';
import { EXAMPLES } from '../examples/index';
import type { AnalysisStatistics } from '../model/types';
import type { AppStatusKind, AppView, ClassDetailsData } from './AppView';
import { CodeEditor } from './CodeEditor';
import { CodeHighlighter } from './CodeHighlighter';
import { DiagramViewer } from './DiagramViewer';

interface ElementIds {
  editor: string;
  editorHighlight: string;
  editorGutterNumbers: string;
  editorDiagnostics: string;
  diagramViewport: string;
  diagramCanvas: string;
  diagramPlaceholder: string;
  outdatedBadge: string;
  classDetails: string;
  detailsTitle: string;
  detailsBadges: string;
  detailsMeta: string;
  detailsBase: string;
  detailsAttributes: string;
  detailsMethods: string;
  goToSourceButton: string;
  closeDetailsButton: string;
  statusMessage: string;
  statusTime: string;
  statClasses: string;
  statAttributes: string;
  statMethods: string;
  statRelations: string;
  exampleSelect: string;
  fileInput: string;
  analyzeButton: string;
  exportButton: string;
  clearButton: string;
  loadFileButton: string;
  zoomInButton: string;
  zoomOutButton: string;
  zoomResetButton: string;
}

function requireElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Элемент с идентификатором "${id}" не найден в index.html`);
  }
  return element as T;
}

/**
 * DOM-реализация представления AppView.
 * Динамические данные (имена классов, члены, диагностические сообщения) вставляются
 * через textContent/createElement, а не через innerHTML — пользовательский код
 * не может попасть в DOM в неэкранированном виде. Единственный innerHTML — слой
 * подсветки редактора, который строится только из экранированных токенов CodeHighlighter.
 */
export class DomUi implements AppView {
  private readonly editor: CodeEditor;
  private readonly viewer: DiagramViewer;
  private readonly elements: {
    diagnostics: HTMLElement;
    viewport: HTMLElement;
    placeholder: HTMLElement;
    outdatedBadge: HTMLElement;
    classDetails: HTMLElement;
    detailsTitle: HTMLElement;
    detailsBadges: HTMLElement;
    detailsMeta: HTMLElement;
    detailsBase: HTMLElement;
    detailsAttributes: HTMLElement;
    detailsMethods: HTMLElement;
    goToSourceButton: HTMLButtonElement;
    statusMessage: HTMLElement;
    statusTime: HTMLElement;
    statClasses: HTMLElement;
    statAttributes: HTMLElement;
    statMethods: HTMLElement;
    statRelations: HTMLElement;
    exampleSelect: HTMLSelectElement;
    fileInput: HTMLInputElement;
  };
  private currentDetails: ClassDetailsData | null = null;
  private goToSourceHandler: ((classId: number) => void) | null = null;

  constructor(ids: ElementIds) {
    const textarea = requireElement<HTMLTextAreaElement>(ids.editor);
    const highlightLayer = requireElement<HTMLElement>(ids.editorHighlight);
    const gutterLayer = requireElement<HTMLElement>(ids.editorGutterNumbers);

    this.elements = {
      diagnostics: requireElement<HTMLElement>(ids.editorDiagnostics),
      viewport: requireElement<HTMLElement>(ids.diagramViewport),
      placeholder: requireElement<HTMLElement>(ids.diagramPlaceholder),
      outdatedBadge: requireElement<HTMLElement>(ids.outdatedBadge),
      classDetails: requireElement<HTMLElement>(ids.classDetails),
      detailsTitle: requireElement<HTMLElement>(ids.detailsTitle),
      detailsBadges: requireElement<HTMLElement>(ids.detailsBadges),
      detailsMeta: requireElement<HTMLElement>(ids.detailsMeta),
      detailsBase: requireElement<HTMLElement>(ids.detailsBase),
      detailsAttributes: requireElement<HTMLElement>(ids.detailsAttributes),
      detailsMethods: requireElement<HTMLElement>(ids.detailsMethods),
      goToSourceButton: requireElement<HTMLButtonElement>(ids.goToSourceButton),
      statusMessage: requireElement<HTMLElement>(ids.statusMessage),
      statusTime: requireElement<HTMLElement>(ids.statusTime),
      statClasses: requireElement<HTMLElement>(ids.statClasses),
      statAttributes: requireElement<HTMLElement>(ids.statAttributes),
      statMethods: requireElement<HTMLElement>(ids.statMethods),
      statRelations: requireElement<HTMLElement>(ids.statRelations),
      exampleSelect: requireElement<HTMLSelectElement>(ids.exampleSelect),
      fileInput: requireElement<HTMLInputElement>(ids.fileInput)
    };

    this.editor = new CodeEditor(textarea, highlightLayer, gutterLayer, new CodeHighlighter());
    this.viewer = new DiagramViewer(this.elements.viewport, requireElement<HTMLElement>(ids.diagramCanvas));

    this.fillExampleSelect();

    this.elements.goToSourceButton.addEventListener('click', () => {
      if (this.currentDetails !== null && this.goToSourceHandler !== null) {
        this.goToSourceHandler(this.currentDetails.id);
      }
    });
    requireElement<HTMLButtonElement>(ids.closeDetailsButton).addEventListener('click', () => {
      this.showClassDetails(null);
    });
  }

  private fillExampleSelect(): void {
    for (const example of EXAMPLES) {
      const option = document.createElement('option');
      option.value = example.id;
      option.textContent = example.title;
      this.elements.exampleSelect.appendChild(option);
    }
  }

  public bindEvents(controller: ApplicationController): void {
    requireElement<HTMLButtonElement>('btn-load-file').addEventListener('click', () => {
      this.elements.fileInput.click();
    });
    this.elements.fileInput.addEventListener('change', () => {
      const file = this.elements.fileInput.files?.[0];
      if (file !== undefined) {
        void controller.loadFile(file);
      }
      this.elements.fileInput.value = '';
    });
    this.elements.exampleSelect.addEventListener('change', () => {
      const value = this.elements.exampleSelect.value;
      if (value !== '') {
        controller.loadExample(value);
      }
    });
    requireElement<HTMLButtonElement>('btn-analyze').addEventListener('click', () => controller.analyze());
    requireElement<HTMLButtonElement>('btn-export-svg').addEventListener('click', () => controller.exportSvg());
    requireElement<HTMLButtonElement>('btn-clear').addEventListener('click', () => controller.clear());

    requireElement<HTMLButtonElement>('btn-zoom-in').addEventListener('click', () => this.viewer.zoomIn());
    requireElement<HTMLButtonElement>('btn-zoom-out').addEventListener('click', () => this.viewer.zoomOut());
    requireElement<HTMLButtonElement>('btn-zoom-reset').addEventListener('click', () => this.viewer.fitToViewport());

    this.editor.onInputChanged(() => controller.editorChanged());
    this.viewer.onClassClick = (classId: number) => controller.selectClass(classId);
    this.goToSourceHandler = (classId: number) => controller.goToSource(classId);

    textareaCtrlEnter(controller, requireElement<HTMLTextAreaElement>('editor'));
  }

  public getEditorValue(): string {
    return this.editor.getValue();
  }

  public setEditorValue(code: string): void {
    this.editor.setValue(code);
  }

  public goToSourceLocation(line: number, column: number, highlightText: string): void {
    this.editor.goToPosition(line, column, highlightText);
  }

  public showDiagnostics(diagnostics: readonly SyntaxDiagnostic[]): void {
    const container = this.elements.diagnostics;
    container.replaceChildren();
    if (diagnostics.length === 0) {
      container.hidden = true;
      return;
    }
    container.hidden = false;
    const header = document.createElement('div');
    header.className = 'diag-header';
    header.textContent = `Синтаксические ошибки (${diagnostics.length})`;
    container.appendChild(header);
    for (const diagnostic of diagnostics) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'diag-row';
      const lineSpan = document.createElement('span');
      lineSpan.className = 'diag-line';
      lineSpan.textContent = `Строка ${diagnostic.line}:${diagnostic.column}`;
      const messageSpan = document.createElement('span');
      messageSpan.className = 'diag-message';
      messageSpan.textContent = diagnostic.message;
      row.appendChild(lineSpan);
      row.appendChild(messageSpan);
      row.addEventListener('click', () => {
        this.editor.goToPosition(diagnostic.line, diagnostic.column, '');
      });
      container.appendChild(row);
    }
  }

  public setStatistics(statistics: AnalysisStatistics): void {
    this.elements.statClasses.textContent = String(statistics.classCount);
    this.elements.statAttributes.textContent = String(statistics.attributeCount);
    this.elements.statMethods.textContent = String(statistics.methodCount);
    this.elements.statRelations.textContent = String(statistics.relationCount);
  }

  public setStatus(kind: AppStatusKind, message: string): void {
    this.elements.statusMessage.textContent = message;
    this.elements.statusMessage.className = `status-message status-${kind}`;
    this.elements.statusTime.textContent = new Date().toLocaleTimeString('ru-RU');
  }

  public renderDiagram(svgMarkup: string): void {
    this.elements.placeholder.hidden = true;
    this.viewer.render(svgMarkup);
  }

  public clearDiagram(): void {
    this.viewer.clear();
  }

  public showPlaceholder(message: string): void {
    this.viewer.clear();
    this.elements.placeholder.textContent = message;
    this.elements.placeholder.hidden = false;
  }

  public showClassDetails(details: ClassDetailsData | null): void {
    this.currentDetails = details;
    const panel = this.elements.classDetails;
    if (details === null) {
      panel.hidden = true;
      this.highlightClass(null);
      return;
    }

    this.elements.detailsTitle.textContent = details.name;
    this.elements.detailsBadges.replaceChildren();
    if (details.isExternal) {
      this.elements.detailsBadges.appendChild(this.createBadge('внешний класс', 'badge-external'));
    }
    if (details.isAbstract) {
      this.elements.detailsBadges.appendChild(this.createBadge('абстрактный', 'badge-abstract'));
    }

    this.elements.detailsMeta.textContent = details.isExternal
      ? 'Класс не объявлен в анализируемом коде'
      : `Объявление: строка ${details.startLine}, столбец ${details.startColumn}`;
    this.elements.detailsBase.textContent = details.baseClassName ?? '—';

    this.fillMemberList(this.elements.detailsAttributes, details.attributes);
    this.fillMemberList(this.elements.detailsMethods, details.methods);
    this.elements.goToSourceButton.hidden = details.isExternal;

    panel.hidden = false;
    this.highlightClass(details.id);
  }

  public highlightClass(classId: number | null): void {
    this.viewer.selectClass(classId);
  }

  public markDiagramOutdated(outdated: boolean): void {
    this.elements.outdatedBadge.hidden = !outdated;
    this.elements.viewport.classList.toggle('is-outdated', outdated);
  }

  private createBadge(text: string, className: string): HTMLSpanElement {
    const badge = document.createElement('span');
    badge.className = `badge ${className}`;
    badge.textContent = text;
    return badge;
  }

  private fillMemberList(listElement: HTMLElement, members: readonly { text: string; isStatic: boolean; isAbstract: boolean }[]): void {
    listElement.replaceChildren();
    if (members.length === 0) {
      const item = document.createElement('li');
      item.className = 'member-empty';
      item.textContent = '— нет —';
      listElement.appendChild(item);
      return;
    }
    for (const member of members) {
      const item = document.createElement('li');
      const textSpan = document.createElement('span');
      textSpan.className = 'member-text';
      textSpan.textContent = member.text;
      if (member.isStatic) {
        textSpan.classList.add('member-static');
      }
      if (member.isAbstract) {
        textSpan.classList.add('member-abstract');
      }
      item.appendChild(textSpan);
      listElement.appendChild(item);
    }
  }
}

/** Сочетание Ctrl+Enter (или Cmd+Enter) запускает анализ. */
function textareaCtrlEnter(controller: ApplicationController, textarea: HTMLTextAreaElement): void {
  textarea.addEventListener('keydown', (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      controller.analyze();
    }
  });
}
