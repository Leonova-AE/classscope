// Пример 2. Инкапсуляция: модификаторы public/private/protected, конструктор, статические члены.
// Ожидается: 1 класс, 4 атрибута, 6 методов (включая конструктор), 0 связей наследования.

class BankAccount {
  public owner: string;
  private balance: number;
  protected currency: string;
  private static totalAccounts: number = 0;

  constructor(owner: string, currency: string) {
    this.owner = owner;
    this.balance = 0;
    this.currency = currency;
    BankAccount.totalAccounts += 1;
  }

  public deposit(amount: number): void {
    if (amount > 0) {
      this.balance += amount;
    }
  }

  public getBalance(): number {
    return this.balance;
  }

  private withdraw(amount: number): boolean {
    if (amount <= this.balance) {
      this.balance -= amount;
      return true;
    }
    return false;
  }

  protected applyServiceFee(): number {
    return Math.round(this.balance * 0.01);
  }

  public static getTotalAccounts(): number {
    return BankAccount.totalAccounts;
  }
}
