import './styles/style.css';
import { SourceCodeAnalyzer } from './analyzer/SourceCodeAnalyzer';
import { ApplicationController } from './controller/ApplicationController';
import { DiagramGenerator } from './diagram/DiagramGenerator';
import { DiagramLayout } from './diagram/DiagramLayout';
import { DomUi } from './ui/DomUi';
import { SvgExporter } from './ui/SvgExporter';

/**
 * Точка входа приложения (композиционный корень):
 * создаются конкретные реализации и собираются в контроллер.
 */
const view = new DomUi({
  editor: 'editor',
  editorHighlight: 'editor-highlight',
  editorGutterNumbers: 'editor-gutter-numbers',
  editorDiagnostics: 'diagnostics',
  diagramViewport: 'diagram-viewport',
  diagramCanvas: 'diagram-canvas',
  diagramPlaceholder: 'diagram-placeholder',
  outdatedBadge: 'outdated-badge',
  classDetails: 'class-details',
  detailsTitle: 'details-title',
  detailsBadges: 'details-badges',
  detailsMeta: 'details-meta',
  detailsBase: 'details-base',
  detailsAttributes: 'details-attributes',
  detailsMethods: 'details-methods',
  goToSourceButton: 'btn-go-to-source',
  closeDetailsButton: 'btn-close-details',
  statusMessage: 'status-message',
  statusTime: 'status-time',
  statClasses: 'stat-classes',
  statAttributes: 'stat-attributes',
  statMethods: 'stat-methods',
  statRelations: 'stat-relations',
  exampleSelect: 'select-example',
  fileInput: 'file-input',
  analyzeButton: 'btn-analyze',
  exportButton: 'btn-export-svg',
  clearButton: 'btn-clear',
  loadFileButton: 'btn-load-file',
  zoomInButton: 'btn-zoom-in',
  zoomOutButton: 'btn-zoom-out',
  zoomResetButton: 'btn-zoom-reset'
});

const controller = new ApplicationController(
  new SourceCodeAnalyzer(),
  new DiagramGenerator(new DiagramLayout()),
  view,
  new SvgExporter()
);

view.bindEvents(controller);

// Возможность открыть пример по ссылке: index.html?example=inheritance
const requestedExample = new URLSearchParams(window.location.search).get('example');
if (requestedExample !== null) {
  controller.loadExample(requestedExample);
} else {
  view.setStatus('idle', 'Введите код или выберите демонстрационный пример.');
  view.showPlaceholder(
    'Выберите пример, загрузите файл или введите TypeScript-код, затем нажмите «Построить UML-диаграмму».'
  );
}
