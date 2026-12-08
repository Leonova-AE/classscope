import { escapeHtml } from '../utils/escapeHtml';

interface HighlightToken {
  readonly text: string;
  readonly cls: string | null;
}

const KEYWORDS = new Set([
  'abstract', 'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'constructor',
  'continue', 'declare', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends', 'false',
  'finally', 'for', 'from', 'function', 'get', 'if', 'implements', 'import', 'in', 'instanceof',
  'interface', 'let', 'new', 'null', 'of', 'private', 'protected', 'public', 'readonly', 'return',
  'set', 'static', 'super', 'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof', 'undefined',
  'void', 'while', 'yield'
]);

const TYPE_NAMES = new Set([
  'string', 'number', 'boolean', 'any', 'unknown', 'never', 'object', 'symbol', 'bigint'
]);

const IDENTIFIER_START = /[A-Za-z_$]/;
const IDENTIFIER_PART = /[A-Za-z0-9_$]/;

/**
 * Лёгкая подсветка синтаксиса TypeScript для редактора.
 *
 * ВАЖНО: это средство ОТОБРАЖЕНИЯ, а не анализа кода — анализ выполняется
 * только TypeScript Compiler API (AST). Токенизатор работает с исходной строкой,
 * и каждый фрагмент экранируется (escapeHtml) перед вставкой в подсвечивающий слой,
 * поэтому пользовательский код не может попасть в DOM в неэкранированном виде.
 */
export class CodeHighlighter {
  public highlight(code: string): string {
    const tokens = this.tokenize(code);
    let html = '';
    for (const token of tokens) {
      html += token.cls === null
        ? escapeHtml(token.text)
        : `<span class="${token.cls}">${escapeHtml(token.text)}</span>`;
    }
    return html;
  }

  private tokenize(code: string): HighlightToken[] {
    const tokens: HighlightToken[] = [];
    let plain = '';
    const flush = (): void => {
      if (plain.length > 0) {
        tokens.push({ text: plain, cls: null });
        plain = '';
      }
    };

    let index = 0;
    while (index < code.length) {
      const char = code[index] as string;
      const pair = code.slice(index, index + 2);

      if (pair === '//') {
        flush();
        const end = code.indexOf('\n', index);
        const stop = end === -1 ? code.length : end;
        tokens.push({ text: code.slice(index, stop), cls: 'tok-comment' });
        index = stop;
        continue;
      }

      if (pair === '/*') {
        flush();
        const end = code.indexOf('*/', index + 2);
        const stop = end === -1 ? code.length : end + 2;
        tokens.push({ text: code.slice(index, stop), cls: 'tok-comment' });
        index = stop;
        continue;
      }

      if (char === '"' || char === "'" || char === '`') {
        flush();
        let cursor = index + 1;
        while (cursor < code.length) {
          const current = code[cursor] as string;
          if (current === '\\') {
            cursor += 2;
            continue;
          }
          if (current === char) {
            cursor += 1;
            break;
          }
          if (char !== '`' && current === '\n') {
            break;
          }
          cursor += 1;
        }
        tokens.push({ text: code.slice(index, cursor), cls: 'tok-string' });
        index = cursor;
        continue;
      }

      const previous = index > 0 ? (code[index - 1] as string) : '';
      if (/[0-9]/.test(char) && !IDENTIFIER_PART.test(previous)) {
        flush();
        let cursor = index;
        while (cursor < code.length && /[0-9a-fA-FxXoObBnN._]/.test(code[cursor] as string)) {
          cursor += 1;
        }
        tokens.push({ text: code.slice(index, cursor), cls: 'tok-number' });
        index = cursor;
        continue;
      }

      if (IDENTIFIER_START.test(char)) {
        let cursor = index;
        while (cursor < code.length && IDENTIFIER_PART.test(code[cursor] as string)) {
          cursor += 1;
        }
        const word = code.slice(index, cursor);
        let cls: string | null = null;
        if (TYPE_NAMES.has(word)) {
          cls = 'tok-type';
        } else if (KEYWORDS.has(word)) {
          cls = 'tok-keyword';
        } else if (word.length > 0 && word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase()) {
          cls = 'tok-type';
        }
        flush();
        tokens.push({ text: word, cls });
        index = cursor;
        continue;
      }

      plain += char;
      index += 1;
    }

    flush();
    return tokens;
  }
}
