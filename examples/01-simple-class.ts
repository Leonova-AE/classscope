// Пример 1. Простой класс с атрибутами и методами.
// Ожидается: 1 класс, 3 атрибута, 3 метода (включая конструктор), 0 связей наследования.

class User {
  name: string;
  email: string;
  age: number;

  constructor(name: string, email: string) {
    this.name = name;
    this.email = email;
    this.age = 0;
  }

  getName(): string {
    return this.name;
  }

  isAdult(): boolean {
    return this.age >= 18;
  }
}
