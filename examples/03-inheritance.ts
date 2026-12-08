// Пример 3. Наследование: базовый класс Animal и производный класс Dog с переопределением метода.
// Ожидается: 2 класса, 2 атрибута, 6 методов (включая конструкторы), 1 связь наследования.

class Animal {
  protected name: string;

  constructor(name: string) {
    this.name = name;
  }

  makeSound(): string {
    return 'Какой-то звук';
  }

  describe(): string {
    return `Меня зовут ${this.name}`;
  }
}

class Dog extends Animal {
  private breed: string;

  constructor(name: string, breed: string) {
    super(name);
    this.breed = breed;
  }

  makeSound(): string {
    return 'Гав-гав';
  }

  fetch(item: string): string {
    return `${this.name} принес ${item}`;
  }
}
