/**
 * Money helpers. We convert DECIMAL values to integer cents before arithmetic
 * so IEEE-754 floats can never drift a total (e.g. 19.99 * 3).
 */

export function toCents(value: string | number): number {
  const asNumber = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(asNumber)) {
    throw new Error(`Invalid monetary value: ${value}`);
  }
  return Math.round(asNumber * 100);
}

export function fromCents(cents: number): string {
  if (!Number.isInteger(cents)) {
    throw new Error(`Cents must be an integer, got ${cents}`);
  }
  return (cents / 100).toFixed(2);
}

export function toMoneyNumber(value: string | number): number {
  return Number(fromCents(toCents(value)));
}
