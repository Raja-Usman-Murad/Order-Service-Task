/**
 * Shared domain constants. Status strings and header names must never be
 * scattered as magic values — they are part of the public contract.
 */

export const OrderStatus = {
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  FAILED: 'FAILED',
} as const;

export type OrderStatusValue = (typeof OrderStatus)[keyof typeof OrderStatus];

export const NotificationType = {
  ORDER_CONFIRMED: 'ORDER_CONFIRMED',
} as const;

export type NotificationTypeValue =
  (typeof NotificationType)[keyof typeof NotificationType];

export const HttpHeader = {
  IDEMPOTENCY_KEY: 'idempotency-key',
  USER_ID: 'x-user-id',
} as const;

export const QueueDriver = {
  BULLMQ: 'bullmq',
  MEMORY: 'memory',
} as const;

export type QueueDriverValue = (typeof QueueDriver)[keyof typeof QueueDriver];

/** Demo user used when the client omits X-User-Id (frontend convenience only). */
export const DEFAULT_USER_ID = 'demo-user';
