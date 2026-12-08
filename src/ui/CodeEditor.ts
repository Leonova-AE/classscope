import type { CodeHighlighter } from './CodeHighlighter';

/** Высота строки редактора. Должна совпадать с CSS (.editor-stack). */
const LINE_HEIGHT = 20;

/**
 * Лёгкий редактор кода: прозрачная textarea поверх слоя подсветки + гуттер с номерами строк.
 * Не использует Monaco; подсветка выполняется классом CodeHighlighter (экранированные токены).
 */
export class CodeEditor {
  private inputChangedHandler: (() => void) | null = null;

  constructor(
    private readonly textarea: HTMLTextAreaElement,
    private readonly highlightLayer: HTMLElement,
    private readonly gutterLayer: HTMLElement,
    private readonly highlighter: CodeHighlighter
  ) {
    this.textarea.addEventListener('input', () => {
      this.refresh();
      this.inputChangedHandler?.();
    });
    this.textarea.addEventListener('scroll', () => this.syncScroll());
    this.textarea.addEventListener('keydown', (event: KeyboardEvent) => {
      if (event.key === 'Tab') {
        event.preventDefault();
        this.textarea.setRangeText('  ', this.textarea.selectionStart, this.textarea.selectionEnd, 'end');
        this.refresh();
        this.inputChangedHandler?.();
      }
    });
    this.refresh();
  }

  public onInputChanged(handler: () => void): void {
    this.inputChangedHandler = handler;
  }

  public getValue(): string {
    return this.textarea.value;
  }

  public setValue(code: string): void {
    this.textarea.value = code;
    this.refresh();
  }

  /** Обновляет подсветку и гуттер (innerHTML подсвеченного слоя содержит только экранированные токены). */
  private refresh(): void {
    this.highlightLayer.innerHTML = `${this.highlighter.highlight(this.textarea.value)}\n`;
    const lineCount = this.textarea.value.split('\n').length;
    const numbers: string[] = [];
    for (let line = 1; line <= lineCount; line++) {
      numbers.push(String(line));
    }
    this.gutterLayer.textContent = numbers.join('\n');
    this.syncScroll();
  }


  private syncScroll(): void {
    const top = this.textarea.scrollTop;
    const left = this.textarea.scrollLeft;
  
    this.highlightLayer.style.transform =
      `translate3d(${-left}px, ${-top}px, 0)`;
  
    this.gutterLayer.style.transform =
      `translateY(${-top}px)`;
  }


  /** Переход к строке/столбцу объявления: фокус, выделение имени, прокрутка и подсветка строки. */
  public goToPosition(line: number, column: number, highlightText: string): void {
    const lines = this.textarea.value.split('\n');
    const safeLine = Math.min(Math.max(line, 1), lines.length);
    const lineText = lines[safeLine - 1] ?? '';
    const lineStartOffset = lines.slice(0, safeLine - 1).reduce((sum, text) => sum + text.length + 1, 0);
    const caretOffset = lineStartOffset + Math.min(Math.max(column, 1) - 1, lineText.length);

    this.textarea.focus();
    // Пытаемся выделить имя класса внутри строки объявления; иначе просто ставим каретку.
    const nameIndex = highlightText.length > 0 ? lineText.indexOf(highlightText) : -1;
    if (nameIndex >= 0) {
      this.textarea.setSelectionRange(lineStartOffset + nameIndex, lineStartOffset + nameIndex + highlightText.length);
    } else {
      this.textarea.setSelectionRange(caretOffset, caretOffset);
    }

    const targetTop = (safeLine - 1) * LINE_HEIGHT;
    this.textarea.scrollTop = Math.max(targetTop - this.textarea.clientHeight / 2, 0);
    this.syncScroll();
    this.flashLine(targetTop);
  }

  private flashLine(contentTop: number): void {
    const stack = this.textarea.parentElement;
    if (stack === null) {
      return;
    }
    const flash = document.createElement('div');
    flash.className = 'editor-flash';
    flash.style.top = `${contentTop}px`;
    stack.appendChild(flash);
    window.setTimeout(() => flash.remove(), 1200);
  }
}
