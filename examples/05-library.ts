// Пример 5. Предметная модель «Библиотека»: независимые классы и иерархия книг.
// Ожидается: 5 классов, 9 атрибутов, 14 методов (включая конструкторы), 2 связи наследования.

class Book {
  public title: string;
  public author: string;

  constructor(title: string, author: string) {
    this.title = title;
    this.author = author;
  }

  summary(): string {
    return `«${this.title}», автор — ${this.author}`;
  }
}

class PrintedBook extends Book {
  public pageCount: number;

  constructor(title: string, author: string, pageCount: number) {
    super(title, author);
    this.pageCount = pageCount;
  }

  summary(): string {
    return `${super.summary()}, страниц: ${this.pageCount}`;
  }
}

class ElectronicBook extends Book {
  public fileSizeMb: number;

  constructor(title: string, author: string, fileSizeMb: number) {
    super(title, author);
    this.fileSizeMb = fileSizeMb;
  }

  summary(): string {
    return `${super.summary()}, размер файла: ${this.fileSizeMb} МБ`;
  }

  download(): string {
    return `Загрузка «${this.title}» (${this.fileSizeMb} МБ)`;
  }
}

class Reader {
  public name: string;
  private borrowedTitles: string[];

  constructor(name: string) {
    this.name = name;
    this.borrowedTitles = [];
  }

  borrow(title: string): void {
    this.borrowedTitles.push(title);
  }

  returnBook(title: string): void {
    this.borrowedTitles = this.borrowedTitles.filter((item) => item !== title);
  }
}

class Library {
  public name: string;
  private books: Book[];
  private readers: Reader[];

  constructor(name: string) {
    this.name = name;
    this.books = [];
    this.readers = [];
  }

  addBook(book: Book): void {
    this.books.push(book);
  }

  registerReader(reader: Reader): void {
    this.readers.push(reader);
  }

  findByTitle(title: string): Book | undefined {
    return this.books.find((book) => book.title === title);
  }
}
