# Материалы для главы 3 курсовой работы (ClassScope)

Краткое техническое описание для третьей главы курсовой работы. Вместо общих
формулировок — проверяемые сведения: имена классов, методы, пути к файлам,
схемы и фактические результаты проверки. Все указанные файлы открываются
в Visual Studio Code и могут быть продемонстрированы на защите.

## 3.1 Проектирование архитектуры приложения

**Компонентная схема** (слои и направления зависимостей):

```mermaid
flowchart LR
    UI["ui: DomUi, CodeEditor,\nCodeHighlighter, DiagramViewer,\nSvgExporter"] --> CTRL
    CTRL["controller:\nApplicationController"] --> AN["analyzer:\nSourceCodeAnalyzer"]
    CTRL --> DG["diagram:\nDiagramGenerator + DiagramLayout"]
    AN --> M["model: UmlModel,\nUmlClass, UmlAttribute,\nUmlMethod, UmlParameter"]
    DG --> M
```

**Принципы, заложенные в архитектуру:**

1. Слой модели (`src/model/`) не зависит ни от DOM, ни от Compiler API, ни от SVG —
   UML-модель можно проверить без браузера.
2. Анализатор (`src/analyzer/`) только превращает текст в модель; генератор
   (`src/diagram/`) только превращает модель в SVG. Компоновка (`DiagramLayout`)
   вынесена из рендера (`DiagramGenerator`), потому что геометрия и разметка —
   разные ответственности и разные наборы тестов.
3. Контроллер (`src/controller/ApplicationController.ts`) внедряет зависимости
   через интерфейсы и конструктор:

```ts
constructor(
  private readonly analyzer: ISourceAnalyzer,
  private readonly generator: IDiagramGenerator,
  private readonly view: AppView,
  private readonly svgExporter: SvgDownloadSink
) {}
```

4. Точка сборки — `src/main.ts`: там создаются конкретные реализации и соединяются
   в контроллер (композиционный корень). Остальной код знает только интерфейсы.

**Ключевые интерфейсы** (файлы `src/analyzer/ISourceAnalyzer.ts`,
`src/diagram/IDiagramGenerator.ts`, `src/ui/AppView.ts`, `src/ui/SvgExporter.ts`):

- `ISourceAnalyzer.analyze(sourceCode: string): AnalysisResult` — контракт анализа;
- `IDiagramGenerator.generate(model: UmlModel): string` — контракт отрисовки;
- `AppView` — 12 методов представления (статусы, статистика, диаграмма, сведения
  о классе), благодаря которому контроллер тестируется без браузера;
- `SvgDownloadSink.export(svg, fileName)` — экспорт без обращения к Blob API в тестах.

**Практическое применение ООП (с точными местами в коде):**

| Принцип | Где смотреть |
|---|---|
| Инкапсуляция | `src/model/UmlClass.ts` — закрытые поля `attributes`, `methods`; доступ только через `addAttribute`, `addMethod`, `getAttributes`, `getMethods` |
| Абстракция | `src/ui/AppView.ts`, `src/analyzer/ISourceAnalyzer.ts`, `src/diagram/IDiagramGenerator.ts` |
| Композиция | `ApplicationController` собирает analyzer + generator + view + exporter; `DiagramGenerator` владеет `DiagramLayout`; `DomUi` владеет `CodeEditor` и `DiagramViewer` |
| Наследование (обоснованное) | `src/analyzer/SourceValidationError.ts` — `extends Error` для отличения ожидаемых ошибок валидации от неожиданных сбоев; других иерархий нет — это осознанное решение |
| Полиморфизм | `tests/controller.test.ts` — контроллер работает с подменными реализациями `FakeAnalyzer`, `FakeGenerator`, `FakeView` того же кода, что и в браузере |

## 3.2 Реализация анализа исходного кода и генерации UML-диаграмм

### Анализ: `src/analyzer/SourceCodeAnalyzer.ts`, метод `analyze()`

Алгоритм (по шагам задания):

1. Проверка размера входа: `MAX_SOURCE_LENGTH = 300 000` символов,
   при превышении — `SourceValidationError`.
2. Построение AST: `ts.createSourceFile('input.ts', sourceCode, ts.ScriptTarget.Latest, true)`.
3. Синтаксические диагностики: приватный метод `collectSyntaxDiagnostics()` читает
   `parseDiagnostics` и переводит смещения в строку/столбец через
   `sourceFile.getLineAndCharacterOfPosition()`; текст —
   `ts.flattenDiagnosticMessageText()`.
4. Обход дерева: `collectClasses()` рекурсивно проходит узлы `ts.forEachChild`
   и обрабатывает `ts.isClassDeclaration` (в порядке объявлений — детерминированно).
5. `collectClass()`: имя (`node.name?.text`), `abstract`, позиция
   (`getLineAndCharacterOfPosition`), базовый класс — `getBaseClassName()` берёт
   только клозу `ExtendsKeyword` (`implements` не считается наследованием).
6. `collectMember()`: свойства (`PropertyDeclaration`) с типом `member.type?.getText()`
   (отсутствующий тип — `null`, не «угадывается»), методы с параметрами
   (`buildParameters()`), конструктор как отдельная операция `constructor`
   с параметрами-свойствами, которые становятся атрибутами класса, геттеры/сеттеры
   как операции `get x`/`set x`.
7. `addExternalBaseClasses()`: базовый класс, не найденный в файле, добавляется
   узлом `isExternal = true` **без** членов и позиции — ничего не выдумывается.

Почему Compiler API: точный AST (комментарий `// class Fake` не создаёт класса —
есть отдельный тест), готовые диагностики с позициями, полная информация
о модификаторах без собственных эвристик, работа в браузере без сервера.

### Генерация: `src/diagram/DiagramLayout.ts` и `src/diagram/DiagramGenerator.ts`

Компоновка (`DiagramLayout.compute()`, константы — `LAYOUT_CONSTANTS`):

- размеры блока: ширина = максимум оценок ширины подписей + отступы (минимум 200 px),
  высота = заголовок (32 px, у внешнего класса 48 px) + секции по 20 px на строку;
- оценка ширины текста — `estimateTextWidth()` (консервативная, моноширинный шрифт),
  усечение длинных подписей (`truncateToWidth()`), поэтому текст не выходит за блок;
- уровни: глубина от корня (`computeDepth` с защитой от циклов) — **базовые классы выше
  производных**; Y-координаты накапливаются по максимальной высоте уровня;
- X-координаты: упорядоченное дерево — потомки размещаются под родителем
  (`computeSubtreeWidth` + `assignX`), независимые классы — в один ряд;
  пересечения исключаются шириной поддеревьев;
- линии наследования: ломаная от верхней грани производного блока к нижней грани
  базового, точки приземления распределены по ширине базового блока, когда детей несколько.

Отрисовка (`DiagramGenerator.renderClassBox()`):

- прямоугольник с тремя секциями и разделителями; имя — по центру, курсив для
  абстрактных классов;
- знаки видимости `+` / `-` / `#` формирует `src/diagram/labels.ts`
  (`formatAttributeText`, `formatMethodText`) — тот же текст идёт в панель сведений;
- подчёркивание статических членов (`text-decoration="underline"`), курсив
  абстрактных методов;
- стрелка генерализации: `<polyline>` + маркер `#uml-triangle` с белой заливкой
  и тёмной обводкой — **незакрашенный треугольник**, направленный к базовому классу;
- внешний класс — стереотип «внешний класс» и пунктирная рамка;
- всё SVG самодостаточно: стили инлайновыми атрибутами, `viewBox`, `width`/`height`,
  XML-декларация добавляется при экспорте (`SvgExporter`).

Безопасность: каждая строка из пользовательского кода проходит `escapeXmlText()`
(`src/utils/escape.ts`); в атрибуты разметки пользовательские данные не попадают —
идентификация класса только числовым `data-class-id`. Тесты проверяют внедрение
`<script>`, `<svg onload=...>` и кавычек.

### Интерфейс: `src/ui/`

- Редактор без Monaco: `CodeEditor` — прозрачная `textarea` над слоем подсветки
  `CodeHighlighter` (токены экранируются `escapeHtml`), гуттер с номерами строк,
  синхронная прокрутка, Tab — два пробела, `Ctrl+Enter` — анализ.
- `DiagramViewer` — масштабирование кнопками и колесом (`zoomBy`), панорамирование
  (`setPointerCapture` включается только при начале перетаскивания — иначе клики
  по классам перехватывались бы viewport), вписывание (`fitToViewport`), выбор класса.
- Панель сведений и «Перейти к исходному коду»: `ApplicationController.selectClass()`
  → `DomUi.showClassDetails()`; `goToSource()` → `CodeEditor.goToPosition()` —
  фокус, прокрутка к строке объявления и выделение имени класса.
- Состояния: пустое (заглушка), успех, «классы не обнаружены», синтаксическая ошибка
  (список диагностик с переходом к строке), ошибка генерации, ошибка файла;
  при любой ошибке прежняя диаграмма удаляется — устаревший результат не показывается;
  при изменении кода показывается бейдж «Код изменён — диаграмма устарела».

## 3.3 Тестирование и оценка результатов

**Автоматизированные тесты** — Vitest, 5 файлов в `tests/`, всего **74 теста,
все проходят** (`npm test`). Покрытие обязательных сценариев задания — полное
(таблица соответствия — в `TEST_REPORT.md`, раздел 2). Примеры проверок
с точными утверждениями:

```ts
// tests/analyzer.test.ts — точные значения объектной модели
expect(add?.parameters.map((p) => p.type)).toEqual(['number', 'number']);
expect(add?.returnType).toBe('number');

// tests/generator.test.ts — проверка SVG, а не отсутствия исключения
expect(svg).toContain('marker-end="url(#uml-triangle)"');
expect(svg).toContain('fill="#ffffff" stroke="#475569"'); // полый треугольник

// tests/layout.test.ts — геометрические границы
expect(boxesOverlap(first, second)).toBe(false); // для всех 5 примеров
```

**Показатели примеров** (анализатор против ожидаемых значений — тест
`tests/examples.test.ts`): 1) 1/3/3/0; 2) 1/4/6/0; 3) 2/2/6/1; 4) 3/3/8/2;
5) 5/9/14/2 (классы/атрибуты/методы/связи). Все совпали.

**Проверка типов и сборка**: `npm run typecheck` — 0 ошибок (strict);
`npm run build` — успех; `npm run preview` — HTTP 200.

**Ручная проверка в браузере** (headless, 1366×768): 13 сценариев — от пустого
состояния до экспорта SVG и его открытия отдельным документом (таблица — в
`TEST_REPORT.md`, раздел 6). В ходе проверки обнаружены и устранены 2 дефекта:
ранний `setPointerCapture` перехватывал клики по классам и кнопкам панели сведений;
CSS `display: flex` заглушки перебивал атрибут `hidden` и она перекрывала диаграмму.

**Ограничения текущей версии** (честная оценка для заключения главы):

- строятся только непосредственные связи `extends`; ассоциации/агрегации/композиции
  не изображаются, так как использование типа не является доказательством связи;
- один файл за запуск; импорты не разрешаются; интерфейсы не включаются в диаграмму;
- тип без явной аннотации показывается пометкой `?` (нейтральное обозначение);
- длинные подписи усекаются на диаграмме (полный текст — в панели сведений);
- сообщения компилятора о синтаксисе выводятся на английском языке.
