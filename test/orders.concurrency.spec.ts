/**
 * Last-item race: N parallel checkouts against stock=1 must yield exactly one
 * success and a non-negative remaining stock. This is the core concurrency test.
 */
import { v4 as uuid } from 'uuid';
import { Order, Product } from '../src/models';
import { buildTestApp, createProduct, postOrder, resetSchema } from './helpers';

describe('POST /orders concurrency (pessimistic locking)', () => {
  beforeEach(async () => {
    await resetSchema();
  });

  it('allows exactly one of N parallel orders when stock is 1', async () => {
    const product = await createProduct({
      name: 'Last Croissant',
      price: '4.25',
      stock: 1,
    });
    const { app, queue } = buildTestApp();
    const parallel = 10;

    const responses = await Promise.all(
      Array.from({ length: parallel }, () =>
        postOrder(
          app,
          { items: [{ productId: product.id, quantity: 1 }] },
          { idempotencyKey: uuid() },
        ),
      ),
    );

    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);
    const unexpected = responses.filter((r) => r.status !== 201 && r.status !== 409);

    expect(unexpected).toHaveLength(0);
    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(parallel - 1);

    const after = await Product.findByPk(product.id);
    expect(after?.stock).toBe(0);
    expect(after?.stock).toBeGreaterThanOrEqual(0);
    expect(await Order.count()).toBe(1);
    expect(queue.enqueued).toHaveLength(1);
  });
});
