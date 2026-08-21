/**
 * Typed domain errors. The error middleware maps these to HTTP status codes;
 * throwing a plain Error or string would collapse everything into 500.
 */

export class AppError extends Error {
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(message: string, statusCode: number, details?: unknown) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 400, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super(message, 404);
  }
}

export class InsufficientStockError extends AppError {
  constructor(
    public readonly products: Array<{
      productId: string;
      name: string;
      requested: number;
      available: number;
    }>,
  ) {
    const names = products.map((p) => p.name).join(', ');
    super(`Insufficient stock for: ${names}`, 409, { products });
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409);
  }
}
