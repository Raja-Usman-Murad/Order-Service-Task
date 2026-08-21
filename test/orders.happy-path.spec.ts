/**
 * Happy path, insufficient stock, and unknown productId.
 */
import { Order, Product } from '../src/models';
import { buildTestApp, createProduct, postOrder, resetSchema, USER_ID } from './helpers';

describe('POST /orders happy path and business errors', () => {
  beforeEach(async () => {
    await resetSchema();
  });

  it('creates an order, calculates server-side total, decrements stock, and enqueues a notification', async () => {
    const beans = await createProduct({
      name: 'Espresso Blend',
      price: '12.50',
      stock: 10,
    });
    const mug = await createProduct({
      name: 'Ceramic Mug',
      price: '18.00',
      stock: 5,
    });
    const { app, queue } = buildTestApp();

    const res = await postOrder(app, {
      items: [
        { productId: beans.id, quantity: 2 },
        { productId: mug.id, quantity: 1 },
      ],
    });

    expect(res.status).toBe(201);
    expect(res.body.order.userId).toBe(USER_ID);
    expect(res.body.order.status).toBe('CONFIRMED');
    // 12.50 * 2 + 18.00 * 1 = 43.00 — never trust a client total
    expect(res.body.order.total).toBe(43);
    expect(res.body.order.items).toEqual(
      expect.arrayContaining([
        { productId: beans.id, quantity: 2, price: 12.5 },
        { productId: mug.id, quantity: 1, price: 18 },
      ]),
    );

    const beansAfter = await Product.findByPk(beans.id);
    const mugAfter = await Product.findByPk(mug.id);
    expect(beansAfter?.stock).toBe(8);
    expect(mugAfter?.stock).toBe(4);

    expect(queue.enqueued).toHaveLength(1);
    expect(queue.enqueued[0]).toMatchObject({
      orderId: res.body.order.id,
      userId: USER_ID,
      type: 'ORDER_CONFIRMED',
    });
  });

  it('returns 409 and leaves stock/orders unchanged when stock is insufficient', async () => {
    const product = await createProduct({
      name: 'Last Croissant',
      price: '4.25',
      stock: 1,
    });
    const { app, queue } = buildTestApp();

    const res = await postOrder(app, {
      items: [{ productId: product.id, quantity: 2 }],
    });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/Insufficient stock/i);
    expect(res.body.details.products[0]).toMatchObject({
      productId: product.id,
      name: 'Last Croissant',
      requested: 2,
      available: 1,
    });

    const after = await Product.findByPk(product.id);
    expect(after?.stock).toBe(1);
    expect(await Order.count()).toBe(0);
    expect(queue.enqueued).toHaveLength(0);
  });

  it('returns 404 when a productId does not exist', async () => {
    const { app, queue } = buildTestApp();
    const missingId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

    const res = await postOrder(app, {
      items: [{ productId: missingId, quantity: 1 }],
    });

    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/not found/i);
    expect(await Order.count()).toBe(0);
    expect(queue.enqueued).toHaveLength(0);
  });
});
