/**
 * Ошибка валидации исходного кода (например, превышение допустимого размера).
 * Отдельный класс позволяет контроллеру отличать ожидаемые ошибки валидации
 * от неожиданных сбоев анализатора.
 */
export class SourceValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SourceValidationError';
  }
}
