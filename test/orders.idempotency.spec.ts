/**
 * Duplicate Idempotency-Key: replay the original order, never double-charge stock.
 */
import { v4 as uuid } from 'uuid';
import { Order, Product } from '../src/models';
import { buildTestApp, createProduct, postOrder, resetSchema } from './helpers';

describe('POST /orders idempotency', () => {
  beforeEach(async () => {
    await resetSchema();
  });

  it('returns the same order on a sequential retry and decrements stock only once', async () => {
    const product = await createProduct({
      name: 'Ceramic Mug',
      price: '18.00',
      stock: 5,
    });
    const { app, queue } = buildTestApp();
    const key = uuid();
    const body = { items: [{ productId: product.id, quantity: 2 }] };

    const first = await postOrder(app, body, { idempotencyKey: key });
    const second = await postOrder(app, body, { idempotencyKey: key });

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.order.id).toBe(first.body.order.id);
    expect(second.body.order.total).toBe(first.body.order.total);

    expect(await Order.count()).toBe(1);
    const after = await Product.findByPk(product.id);
    expect(after?.stock).toBe(3);
    expect(queue.enqueued).toHaveLength(1);
  });

  it('returns the original order when two retries with the same key race', async () => {
    const product = await createProduct({
      name: 'Espresso Blend',
      price: '12.50',
      stock: 10,
    });
    const { app, queue } = buildTestApp();
    const key = uuid();
    const body = { items: [{ productId: product.id, quantity: 1 }] };

    const [a, b] = await Promise.all([
      postOrder(app, body, { idempotencyKey: key }),
      postOrder(app, body, { idempotencyKey: key }),
    ]);

    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([200, 201]);
    expect(a.body.order.id).toBe(b.body.order.id);
    expect(await Order.count()).toBe(1);
    const after = await Product.findByPk(product.id);
    expect(after?.stock).toBe(9);
    expect(queue.enqueued).toHaveLength(1);
  });
});
