/**
 * DB access for orders/products. Keeps raw Sequelize calls out of the service
 * so the service reads as business rules, not query builders.
 */
import { Transaction, UniqueConstraintError } from 'sequelize';
import { Order } from '../models/order.model';
import { OrderItem } from '../models/order-item.model';
import { Product } from '../models/product.model';
import { OrderStatusValue } from '../constants';

export function isUniqueConstraintError(err: unknown): boolean {
  if (err instanceof UniqueConstraintError) {
    return true;
  }
  const maybe = err as { name?: string; original?: { code?: string; errno?: number } };
  return (
    maybe?.name === 'SequelizeUniqueConstraintError' ||
    maybe?.original?.code === 'ER_DUP_ENTRY' ||
    maybe?.original?.errno === 1062
  );
}

export class OrdersRepository {
  findByIdempotencyKey(idempotencyKey: string, transaction?: Transaction) {
    return Order.findOne({
      where: { idempotencyKey },
      include: [{ model: OrderItem, as: 'items' }],
      transaction,
    });
  }

  /**
   * Pessimistic lock: SELECT ... FOR UPDATE.
   * productIds MUST already be sorted by the caller to keep lock acquisition
   * order deterministic and avoid deadlocks between concurrent multi-item orders.
   */
  findProductsForUpdate(productIds: string[], transaction: Transaction) {
    return Product.findAll({
      where: { id: productIds },
      // PK order matches the caller's sorted ids so InnoDB lock acquisition
      // is deterministic across concurrent multi-item carts.
      order: [['id', 'ASC']],
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
  }

  saveProduct(product: Product, transaction: Transaction) {
    return product.save({ transaction });
  }

  createOrder(
    attrs: {
      userId: string;
      total: string;
      status: OrderStatusValue;
      idempotencyKey: string;
    },
    transaction: Transaction,
  ) {
    return Order.create(attrs, { transaction });
  }

  createItems(
    items: Array<{ orderId: string; productId: string; quantity: number; price: string }>,
    transaction: Transaction,
  ) {
    return OrderItem.bulkCreate(items, { transaction });
  }

  countByIdempotencyKey(idempotencyKey: string) {
    return Order.count({ where: { idempotencyKey } });
  }
}
