// Пример 4. Трёхуровневая иерархия наследования: Vehicle -> Car -> ElectricCar.
// Ожидается: 3 класса, 3 атрибута, 8 методов (включая конструкторы), 2 связи наследования.

class Vehicle {
  protected brand: string;

  constructor(brand: string) {
    this.brand = brand;
  }

  info(): string {
    return `Транспорт: ${this.brand}`;
  }
}

class Car extends Vehicle {
  private doorsCount: number;

  constructor(brand: string, doorsCount: number) {
    super(brand);
    this.doorsCount = doorsCount;
  }

  info(): string {
    return `Автомобиль ${this.brand}, дверей: ${this.doorsCount}`;
  }

  honk(): void {
    console.log('Бип-бип');
  }
}

class ElectricCar extends Car {
  private batteryLevel: number;

  constructor(brand: string, doorsCount: number, batteryLevel: number) {
    super(brand, doorsCount);
    this.batteryLevel = batteryLevel;
  }

  charge(): void {
    this.batteryLevel = 100;
  }

  info(): string {
    return `Электромобиль ${this.brand}, заряд: ${this.batteryLevel}%`;
  }
}
