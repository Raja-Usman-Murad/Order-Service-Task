/**
 * Order creation: transactions, pessimistic locking, and idempotency.
 * Controllers must not contain any of this — HTTP in, domain out.
 */
import { Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import { NotificationType, OrderStatus } from '../constants';
import {
  ConflictError,
  InsufficientStockError,
  NotFoundError,
} from '../errors/app-errors';
import { Order } from '../models/order.model';
import { OrderItem } from '../models/order-item.model';
import { Product } from '../models/product.model';
import { NotificationQueue } from '../notification/notification-queue.interface';
import { fromCents, toCents, toMoneyNumber } from '../utils/money';
import { isUniqueConstraintError, OrdersRepository } from './orders.repository';

export interface OrderItemInput {
  productId: string;
  quantity: number;
}

export interface CreateOrderInput {
  userId: string;
  items: OrderItemInput[];
  idempotencyKey: string;
}

export interface OrderResponse {
  id: string;
  userId: string;
  total: number;
  status: string;
  items: Array<{ productId: string; quantity: number; price: number }>;
}

export interface CreateOrderResult {
  order: OrderResponse;
  created: boolean;
}

export class OrdersService {
  constructor(
    private readonly repo: OrdersRepository,
    private readonly notificationQueue: NotificationQueue,
  ) {}

  /**
   * Invariant: creating an order either fully commits (stock decremented +
   * CONFIRMED row + line items) or fully rolls back. Stock can never go
   * negative; the same idempotency key can never produce two orders.
   */
  async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
    const existing = await this.repo.findByIdempotencyKey(input.idempotencyKey);
    if (existing) {
      return this.replayExisting(existing);
    }

    let created = false;
    let persisted: { order: Order; items: OrderItem[] };

    try {
      // READ COMMITTED: after we unblock from FOR UPDATE we must see the
      // sibling transaction's committed order/stock. REPEATABLE READ would
      // keep a pre-wait snapshot for non-locking SELECTs and hide the winner,
      // so the re-check could miss and we'd either unique-violate or 409 on
      // stock that was already sold to *this* idempotency key.
      persisted = await sequelize.transaction(
        { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
        async (transaction) => {
        // Lock in sorted id order so two carts that share products always
        // acquire row locks in the same sequence — prevents A-then-B vs B-then-A deadlocks.
        const sortedItems = [...input.items].sort((a, b) =>
          a.productId.localeCompare(b.productId),
        );
        const productIds = sortedItems.map((i) => i.productId);

        // Option A — pessimistic row locking (SELECT ... FOR UPDATE).
        // This serializes writers on the *same* product row: a second transaction
        // blocks here until the first commits/rolls back, so it observes the
        // already-decremented stock. Unrelated products are not locked, so
        // throughput on disjoint catalogs is unaffected.
        const products = await this.repo.findProductsForUpdate(productIds, transaction);

        // Re-check after acquiring locks: a concurrent retry with the same key
        // may have committed while we were waiting on FOR UPDATE. Without this
        // we would see stock=0 and return 409 instead of the original order.
        const raced = await this.repo.findByIdempotencyKey(
          input.idempotencyKey,
          transaction,
        );
        if (raced) {
          return {
            order: raced,
            items: (raced.get('items') as OrderItem[] | undefined) ?? [],
          };
        }

        const productById = new Map(products.map((p) => [p.id, p]));
        const missing = productIds.filter((id) => !productById.has(id));
        if (missing.length > 0) {
          throw new NotFoundError(`Product not found: ${missing.join(', ')}`);
        }

        const insufficient = sortedItems
          .filter((item) => {
            const product = productById.get(item.productId) as Product;
            return product.stock < item.quantity;
          })
          .map((item) => {
            const product = productById.get(item.productId) as Product;
            return {
              productId: product.id,
              name: product.name,
              requested: item.quantity,
              available: product.stock,
            };
          });
        if (insufficient.length > 0) {
          throw new InsufficientStockError(insufficient);
        }

        // Server-side price only — any client-supplied price is ignored (it is
        // not even on the DTO). Arithmetic happens in integer cents.
        let totalCents = 0;
        for (const item of sortedItems) {
          const product = productById.get(item.productId) as Product;
          totalCents += toCents(product.price) * item.quantity;
          // Invariant: post-decrement stock is still >= 0 (pre-checked above).
          product.stock -= item.quantity;
          product.version += 1;
          await this.repo.saveProduct(product, transaction);
        }

        const order = await this.repo.createOrder(
          {
            userId: input.userId,
            total: fromCents(totalCents),
            status: OrderStatus.CONFIRMED,
            idempotencyKey: input.idempotencyKey,
          },
          transaction,
        );

        const items = await this.repo.createItems(
          sortedItems.map((item) => {
            const product = productById.get(item.productId) as Product;
            return {
              orderId: order.id,
              productId: item.productId,
              quantity: item.quantity,
              price: product.price,
            };
          }),
          transaction,
        );
        created = true;
        return { order, items };
      },
      );
    } catch (err) {
      // The unique index is the actual source of truth; the pre-check is just
      // an optimization to avoid unnecessary work. Two retries that pass the
      // pre-check together collide here — we re-fetch rather than 500.
      if (isUniqueConstraintError(err)) {
        const winner = await this.repo.findByIdempotencyKey(input.idempotencyKey);
        if (winner) {
          return this.replayExisting(winner);
        }
      }
      throw err;
    }

    // Notification enqueue happens strictly after commit — this guarantees we
    // never notify for an order that doesn't actually exist. If enqueue itself
    // fails, the order is still valid; we log and return 201 rather than
    // pretending the purchase failed.
    if (created) {
      try {
        await this.notificationQueue.enqueue({
          orderId: persisted.order.id,
          userId: persisted.order.userId,
          type: NotificationType.ORDER_CONFIRMED,
        });
      } catch (err) {
        console.error(
          `failed to enqueue notification for order ${persisted.order.id}`,
          err,
        );
      }
    }

    return { order: toOrderResponse(persisted.order, persisted.items), created };
  }

  private replayExisting(existing: Order): CreateOrderResult {
    if (existing.status === OrderStatus.CONFIRMED) {
      return { order: toOrderResponse(existing), created: false };
    }
    if (existing.status === OrderStatus.PENDING) {
      throw new ConflictError('request already in progress');
    }
    throw new ConflictError(
      'A previous attempt with this Idempotency-Key failed; use a new key',
    );
  }
}

function toOrderResponse(order: Order, items?: OrderItem[]): OrderResponse {
  const lineItems =
    items ?? (order.get('items') as OrderItem[] | undefined) ?? [];
  return {
    id: order.id,
    userId: order.userId,
    total: toMoneyNumber(order.total),
    status: order.status,
    items: lineItems.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      price: toMoneyNumber(item.price),
    })),
  };
}
