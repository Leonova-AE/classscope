# Архитектура ClassScope

Документ описывает фактическую архитектуру приложения: все классы, интерфейсы,
связи между ними и путь данных от исходного текста до SVG. Описание соответствует
реальному коду в `src/` (проверено автоматическими тестами и ручным запуском).

## 1. Обоснование архитектуры

Приложение разбито на пять слоёв с одной ответственностью у каждого:

```
ui (DomUi, редактор, просмотр диаграммы)
        ↕  контракт AppView
controller (ApplicationController)
   ↕ контракт ISourceAnalyzer      ↕ контракт IDiagramGenerator
analyzer (SourceCodeAnalyzer)   diagram (DiagramLayout → DiagramGenerator)
        ↘                           ↙
             model (UmlModel и классы UML)
```

Ключевые решения:

1. **Модель отделена от всего остального.** Классы `src/model/` не знают ни о DOM,
   ни о Compiler API, ни о SVG. Это обычные объекты — их можно сериализовать,
   сравнивать и тестировать без браузера.
2. **Анализатор не рисует.** `SourceCodeAnalyzer` только превращает текст в `UmlModel`
   и диагностики. Он не содержит ни одного упоминания SVG или DOM.
3. **Генератор не парсит.** `DiagramGenerator` получает готовую `UmlModel` и не
   импортирует `typescript`.
4. **Интерфейс не обходит слои.** `DomUi` знает только контроллер; контроллер знает
   только интерфейсы `ISourceAnalyzer`, `IDiagramGenerator`, `AppView`, `SvgDownloadSink`.
5. **Компоновка отдельно от рендера.** `DiagramLayout` вычисляет геометрию (числа),
   `DiagramGenerator` превращает её в SVG-разметку. Геометрию можно тестировать
   без разбора разметки.
6. **Зависимости внедряются через конструктор** (композиция, инверсия зависимостей).
   Единственное место сборки — `src/main.ts` (композиционный корень).

## 2. Основные классы и их обязанности

| Класс / файл | Ответственность |
|---|---|
| `UmlParameter` (`src/model/UmlParameter.ts`) | Параметр метода: имя, явно указанный тип или `null`, признак необязательности. Метод `getDisplayText()` — текст «имя: тип». |
| `UmlAttribute` (`src/model/UmlAttribute.ts`) | Атрибут класса: имя, тип (`null`, если не указан), видимость, `isStatic`, `isReadonly`. |
| `UmlMethod` (`src/model/UmlMethod.ts`) | Операция класса: имя, параметры, возвращаемый тип, видимость, `isStatic`, `isAbstract`, `isConstructor` (конструктор — отдельная операция без возвращаемого типа). |
| `UmlClass` (`src/model/UmlClass.ts`) | Класс: имя, признак внешнего класса, признак абстрактности, базовый класс, строка/столбец объявления. **Коллекции членов закрыты (`private readonly`)** и доступны только через `addAttribute`, `addMethod`, `getAttributes`, `getMethods`. |
| `UmlModel` (`src/model/UmlModel.ts`) | Коллекция классов; `getInheritanceRelations()` — связи наследования; `getStatistics()` — статистика; `findClassByName()`. |
| `SourceCodeAnalyzer` (`src/analyzer/SourceCodeAnalyzer.ts`) | Разбор кода в AST (`ts.createSourceFile`), сбор синтаксических диагностик, обход объявлений классов и их членов, определение `extends`, создание внешних узлов. Метод `analyze(sourceCode): AnalysisResult`. |
| `SourceValidationError` (`src/analyzer/SourceValidationError.ts`) | Ошибка валидации входных данных (наследует `Error` — единственное обоснованное наследование реализации). |
| `DiagramLayout` (`src/diagram/DiagramLayout.ts`) | Расчёт компоновки: размеры блоков по числу членов, уровни иерархии (базовые выше), упорядоченное дерево (потомки под родителем), защита от пересечений, точки линий наследования. Метод `compute(model): LayoutResult`. |
| `DiagramGenerator` (`src/diagram/DiagramGenerator.ts`) | Превращение `LayoutResult` в строку SVG: три секции блока, знаки `+/-/#`, курсив для абстрактного, подчёркивание для статического, полая стрелка генерализации, стереотип «внешний класс», экранирование всех пользовательских строк. Метод `generate(model): string`. |
| `ApplicationController` (`src/controller/ApplicationController.ts`) | Координация: `analyze()`, `loadExample()`, `loadFile()`, `selectClass()`, `goToSource()`, `editorChanged()`, `clear()`, `exportSvg()`. Содержит все проверки входных данных и обработку ошибок. |
| `DomUi` (`src/ui/DomUi.ts`) | DOM-реализация контракта `AppView`: редактор, статистика, статусы, список диагностик, панель сведений, привязка событий (`bindEvents`). |
| `CodeEditor` (`src/ui/CodeEditor.ts`) | Лёгкий редактор: textarea поверх слоя подсветки, гуттер с номерами строк, синхронная прокрутка, `goToPosition()` — переход и выделение имени класса, вставка отступа по Tab. |
| `CodeHighlighter` (`src/ui/CodeHighlighter.ts`) | Токенизатор для **отображения** (не анализа!): ключевые слова, строки, комментарии, числа, имена типов; каждый фрагмент экранируется `escapeHtml`. |
| `DiagramViewer` (`src/ui/DiagramViewer.ts`) | Масштабирование (кнопки, колесо мыши), панорамирование, «вписать», выбор класса кликом (`onClassClick`), визуальное выделение (`selectClass`). |
| `SvgExporter` (`src/ui/SvgExporter.ts`) | Скачивание SVG через Blob и временную ссылку; реализует `SvgDownloadSink`. |

Вспомогательные модули: `src/utils/escape.ts` (экранирование XML/SVG),
`src/utils/escapeHtml.ts` (экранирование для слоя подсветки),
`src/diagram/labels.ts` (единые текстовые представления членов класса в нотации UML),
`src/examples/index.ts` (реестр 5 демонстрационных примеров).

## 3. Используемые интерфейсы

| Интерфейс | Кто реализует | Зачем |
|---|---|---|
| `ISourceAnalyzer` (`analyze(sourceCode): AnalysisResult`) | `SourceCodeAnalyzer` | Отделяет контракт анализа от реализации; контроллер и тесты используют абстракцию. |
| `IDiagramGenerator` (`generate(model): string`) | `DiagramGenerator` | Позволяет подменять генератор в тестах контроллера. |
| `AppView` (`src/ui/AppView.ts`) | `DomUi` (в тестах — `FakeView`) | Контракт представления: контроллер не знает о DOM. Именно через подмену этого интерфейса проверяется обработка ошибок контроллером. |
| `SvgDownloadSink` (`export(svg, fileName)`) | `SvgExporter` | Экспорт без обращения к браузерным API в тестах. |
| `SyntaxDiagnostic` | — | Данные (строка, столбец, сообщение) о синтаксической ошибке. |

## 4. Отношения между классами

- **Композиция (владение частями):**
  - `UmlModel` ◇— `UmlClass` — модель владеет классами;
  - `UmlClass` ◇— `UmlAttribute`, `UmlMethod` — класс владеет членами;
  - `UmlMethod` ◇— `UmlParameter` — метод владеет параметрами;
  - `DiagramGenerator` ◆— `DiagramLayout` — генератор создаёт и владеет компоновщиком;
  - `DomUi` ◆— `CodeEditor`, `DiagramViewer` — представление владеет редактором и просмотрщиком;
  - `CodeEditor` ◆— `CodeHighlighter`.
- **Зависимость через абстракции (композиция компонентов приложения):**
  - `ApplicationController` → `ISourceAnalyzer`, `IDiagramGenerator`, `AppView`, `SvgDownloadSink`.
- **Реализации интерфейсов:** `SourceCodeAnalyzer` ⫽ `ISourceAnalyzer`,
  `DiagramGenerator` ⫽ `IDiagramGenerator`, `DomUi` ⫽ `AppView`, `SvgExporter` ⫽ `SvgDownloadSink`.
- **Наследование реализации:** только `SourceValidationError extends Error` — оно даёт
  реальную пользу (контроллер отличает ожидаемую ошибку валидации от неожиданного сбоя).
  Искусственных иерархий в проекте нет.
- **Полиморфизм:** контроллер работает с `AppView`/`ISourceAnalyzer`/`IDiagramGenerator`
  без знания конкретных классов; в `tests/controller.test.ts` подставляются `FakeView`,
  `FakeAnalyzer`, `FakeGenerator` — тот же код контроллера выполняется с другими реализациями.

## 5. Путь данных от исходного текста до SVG

1. Пользователь вводит код в редактор / загружает `.ts` / выбирает пример
   (`examples/*.ts` подключаются через импорт `?raw`).
2. `ApplicationController.analyze()`: проверки пустого ввода и размера (`MAX_SOURCE_LENGTH`).
3. `SourceCodeAnalyzer.analyze()`:
   `ts.createSourceFile('input.ts', source, ScriptTarget.Latest, true)` → AST;
   синтаксические диагностики из `parseDiagnostics` (номер строки/столбца,
   `ts.flattenDiagnosticMessageText`);
   рекурсивный обход `ts.forEachChild`: `ClassDeclaration` → имя, `abstract`,
   `heritageClauses` (только `ExtendsKeyword`), позиция (`getLineAndCharacterOfPosition`);
   члены: `PropertyDeclaration`, `MethodDeclaration`, `ConstructorDeclaration`
   (параметры-свойства → атрибуты), `Get/SetAccessorDeclaration`;
   модификаторы через свойство `modifiers` узлов;
   внешние базовые классы добавляются узлами без членов.
4. Если есть диагностики — контроллер показывает ошибки, **удаляет старую диаграмму**
   и завершает операцию без статуса успеха.
5. `UmlModel` → `model.getStatistics()` → панель анализа.
6. `DiagramLayout.compute(model)`: подписи (`formatAttributeText`/`formatMethodText`),
   оценка ширины текста и усечение, уровни (глубина от корня, защита от циклов),
   X по поддеревьям (потомки под родителем, соседи без пересечений), Y по уровням,
   линии наследования (верхняя грань производного → нижняя грань базового,
   точки приземления распределены по ширине базового блока).
7. `DiagramGenerator.generate(model)`: SVG-строка — заголовок с `viewBox`,
   маркер полого треугольника, фон, линии, блоки (`<g class="uml-class" data-class-id="…">`),
   все пользовательские строки через `escapeXmlText`.
8. `DomUi.renderDiagram()`: `DiagramViewer.render()` вставляет разметку, вписывает
   масштаб; статистика и статус успеха; диаграмма больше не помечена устаревшей.
9. Экспорт: `SvgExporter.export()` добавляет XML-декларацию и скачивает файл.

Детерминированность: обход AST и алгоритмы компоновки не зависят от времени,
случайности или окружения — одинаковый вход даёт побайтово одинаковый SVG
(проверено тестами).

## 6. Примеры применения ООП

- **Инкапсуляция:** `UmlClass` хранит `attributes`/`methods` в закрытых полях,
  изменение — только через `addAttribute`/`addMethod`; `SourceCodeAnalyzer` скрывает
  приватные методы `collectClass`, `collectMember`, `getBaseClassName` и т. д.
- **Абстракция:** контракты `ISourceAnalyzer`, `IDiagramGenerator`, `AppView`,
  `SvgDownloadSink` описывают «что», без «как».
- **Наследование:** `SourceValidationError extends Error` — обоснованное расширение
  стандартного класса ошибки; других иерархий нет, что осознанное решение (композиция
  предпочтительнее искусственного наследования).
- **Полиморфизм:** контроллер выполняется с `DomUi` в браузере и с `FakeView` в тестах;
  анализ в приложении выполняет `SourceCodeAnalyzer`, а в части тестов — `FakeAnalyzer`.
- **Композиция:** контроллер собирает из частей приложение; `DiagramGenerator`
  использует `DiagramLayout`; `DomUi` собирает редактор и просмотрщик.

## 7. Почему выбран TypeScript Compiler API

1. **Полноценный AST**: `createSourceFile` строит точное синтаксическое дерево —
   комментарии, строки и вложенные конструкции не спутать с объявлениями
   (`// class Fake` не создаёт класс — проверено тестом).
2. **Точный разбор модификаторов и типов**: видимость, `static`, `readonly`,
   `abstract`, параметры-свойства конструктора и наследование читаются из узлов,
   а не угадываются по тексту.
3. **Готовые синтаксические диагностики** с позициями — не нужно писать собственный
   валидатор.
4. **Один язык**: и приложение, и анализируемый код — TypeScript; компилятор
   поставляется как npm-пакет и работает в браузере без сервера.
5. Регулярные выражения для разбора кода **не используются** — только для
   экранирования символов и вспомогательных проверок, не связанных с анализом.

## 8. Схема компонентов (Mermaid)

```mermaid
flowchart LR
    subgraph UI["Слой интерфейса (браузер)"]
        ED["CodeEditor\n+ CodeHighlighter"]
        DV["DiagramViewer"]
        DOMUI["DomUi (AppView)"]
        EXP["SvgExporter (SvgDownloadSink)"]
    end
    subgraph CTRL["Слой координации"]
        AC["ApplicationController"]
    end
    subgraph ANALYSIS["Слой анализа"]
        SCA["SourceCodeAnalyzer\n(ISourceAnalyzer)"]
    end
    subgraph DIAGRAM["Слой диаграммы"]
        DL["DiagramLayout"]
        DG["DiagramGenerator\n(IDiagramGenerator)"]
    end
    subgraph MODEL["Объектная модель"]
        UM["UmlModel\nUmlClass, UmlAttribute,\nUmlMethod, UmlParameter"]
    end

    ED -->|Ctrl+Enter / кнопки| DOMUI
    DOMUI -->|события| AC
    AC -->|analyze| SCA
    SCA -->|UmlModel + diagnostics| AC
    AC -->|generate| DG
    DG --> DL
    DG -->|SVG-строка| AC
    AC -->|renderDiagram / статусы / детали| DOMUI
    DOMUI --> ED
    DOMUI --> DV
    AC --> EXP
    SCA --> UM
    DG --> UM
```

## 9. UML-диаграмма классов самого приложения (Mermaid)

Диаграмма отражает фактические классы и связи проекта (сравните с `src/`):

```mermaid
classDiagram
    direction TB

    class ISourceAnalyzer {
        <<interface>>
        +analyze(sourceCode) AnalysisResult
    }
    class SourceCodeAnalyzer {
        -collectSyntaxDiagnostics(sourceFile) SyntaxDiagnostic$
        -collectClasses(node, model) void
        -collectClass(node, sourceFile, model) void
        -getBaseClassName(node, sourceFile) string
        -collectMember(member, umlClass, sourceFile) void
        -buildParameters(parameters, sourceFile) UmlParameter$
        -getVisibility(node) Visibility$
        -addExternalBaseClasses(model) void
        +analyze(sourceCode) AnalysisResult
    }
    class IDiagramGenerator {
        <<interface>>
        +generate(model) string
    }
    class DiagramLayout {
        +compute(model) LayoutResult
    }
    class DiagramGenerator {
        -layout : DiagramLayout
        -render(result) string
        +generate(model) string
    }
    class ApplicationController {
        -lastSvgMarkup : string
        -lastModel : UmlModel
        +analyze() void
        +loadExample(exampleId) void
        +loadFile(file) Promise
        +selectClass(classId) void
        +goToSource(classId) void
        +editorChanged() void
        +clear() void
        +exportSvg() void
    }
    class AppView {
        <<interface>>
        +getEditorValue() string
        +setEditorValue(code) void
        +goToSourceLocation(line, column, text) void
        +showDiagnostics(diagnostics) void
        +setStatistics(statistics) void
        +setStatus(kind, message) void
        +renderDiagram(svg) void
        +clearDiagram() void
        +showPlaceholder(message) void
        +showClassDetails(details) void
        +highlightClass(classId) void
        +markDiagramOutdated(outdated) void
    }
    class DomUi {
        -editor : CodeEditor
        -viewer : DiagramViewer
        +bindEvents(controller) void
    }
    class CodeEditor {
        -highlighter : CodeHighlighter
        +goToPosition(line, column, text) void
    }
    class CodeHighlighter
    class DiagramViewer {
        +onClassClick : Function
        +fitToViewport() void
        +selectClass(classId) void
    }
    class SvgExporter
    class SvgDownloadSink {
        <<interface>>
        +export(svg, fileName) void
    }
    class SourceValidationError
    class UmlModel {
        -classes : UmlClass$
        +addClass(umlClass) void
        +getClasses() UmlClass$
        +getInheritanceRelations() InheritanceRelation$
        +getStatistics() AnalysisStatistics
    }
    class UmlClass {
        -attributes : UmlAttribute$
        -methods : UmlMethod$
        +addAttribute(attribute) void
        +addMethod(method) void
    }
    class UmlAttribute
    class UmlMethod {
        -parameters : UmlParameter$
    }
    class UmlParameter

    SourceCodeAnalyzer ..|> ISourceAnalyzer
    DiagramGenerator ..|> IDiagramGenerator
    DomUi ..|> AppView
    SvgExporter ..|> SvgDownloadSink
    SourceValidationError --> Error : наследует

    ApplicationController --> ISourceAnalyzer : использует
    ApplicationController --> IDiagramGenerator : использует
    ApplicationController --> AppView : обновляет
    ApplicationController --> SvgDownloadSink : экспорт
    DiagramGenerator --> DiagramLayout : композиция
    DomUi --> CodeEditor : композиция
    DomUi --> DiagramViewer : композиция
    CodeEditor --> CodeHighlighter : композиция

    UmlModel o-- UmlClass
    UmlClass o-- UmlAttribute
    UmlClass o-- UmlMethod
    UmlMethod o-- UmlParameter
    SourceCodeAnalyzer ..> UmlModel : создаёт
    DiagramGenerator ..> UmlModel : читает
```

## 10. Безопасность и устойчивость

- Исходный код пользователя считается недоверенным вводом: проверяются размер
  (`MAX_SOURCE_LENGTH = 300 000` символов, файл ≤ 512 КБ) и расширение файла.
- В SVG пользовательские строки попадают только через `escapeXmlText`
  (экранируются `& < > " '`); в атрибуты разметки пользовательские данные не
  вставляются (`data-class-id` — числовой индекс). Проверено тестами на внедрение
  `<script>` и обработчиков `onerror`.
- В DOM пользовательские строки вставляются только через `textContent`/`createElement`;
  единственный `innerHTML` — слой подсветки редактора, собранный из экранированных
  токенов `CodeHighlighter`.
- Анализируемый код **не выполняется**: нет `eval`, `new Function`, воркеров;
  используется только парсер компилятора.
- Все исключения (анализатор, генератор, файл, экспорт) перехватываются контроллером
  и превращаются в понятные сообщения; приложение не завершается аварийно.
- Сетевых вызовов нет — приложение работает офлайн.
