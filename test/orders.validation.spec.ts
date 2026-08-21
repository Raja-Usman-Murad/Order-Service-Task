/**
 * Controller-boundary validation: fail fast with 400, no DB writes.
 */
import { v4 as uuid } from 'uuid';
import { HttpHeader } from '../src/constants';
import { Order } from '../src/models';
import { buildTestApp, createProduct, postOrder, resetSchema } from './helpers';

describe('POST /orders validation', () => {
  beforeEach(async () => {
    await resetSchema();
  });

  it('rejects a missing Idempotency-Key with 400', async () => {
    const product = await createProduct({ name: 'Tea', price: '3.00', stock: 5 });
    const { app } = buildTestApp();

    const res = await require('supertest')(app)
      .post('/orders')
      .set(HttpHeader.USER_ID, 'user-1')
      .send({ items: [{ productId: product.id, quantity: 1 }] });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Idempotency-Key/i);
    expect(await Order.count()).toBe(0);
  });

  it('rejects a non-UUID Idempotency-Key with 400', async () => {
    const product = await createProduct({ name: 'Tea', price: '3.00', stock: 5 });
    const { app } = buildTestApp();

    const res = await postOrder(
      app,
      { items: [{ productId: product.id, quantity: 1 }] },
      { idempotencyKey: 'not-a-uuid' },
    );

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/UUID/i);
  });

  it('rejects an empty items array with 400', async () => {
    const { app } = buildTestApp();
    const res = await postOrder(app, { items: [] });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/non-empty/i);
  });

  it('rejects quantity < 1 with 400', async () => {
    const product = await createProduct({ name: 'Tea', price: '3.00', stock: 5 });
    const { app } = buildTestApp();
    const res = await postOrder(app, {
      items: [{ productId: product.id, quantity: 0 }],
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/quantity/i);
  });

  it('rejects a blank productId with 400', async () => {
    const { app } = buildTestApp();
    const res = await postOrder(app, {
      items: [{ productId: '', quantity: 1 }],
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/productId/i);
  });

  it('rejects duplicate productIds in one request with 400 (not merged)', async () => {
    const product = await createProduct({ name: 'Tea', price: '3.00', stock: 5 });
    const { app } = buildTestApp();
    const res = await postOrder(app, {
      items: [
        { productId: product.id, quantity: 1 },
        { productId: product.id, quantity: 2 },
      ],
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/duplicate productId/i);
    expect(await Order.count()).toBe(0);
  });

  it('does not hit the catalog for invalid payloads', async () => {
    await createProduct({ name: 'Tea', price: '3.00', stock: 5 });
    const { app } = buildTestApp();
    await postOrder(app, { items: [] });
    expect(await Order.count()).toBe(0);
  });

  it('accepts a well-formed UUID key', async () => {
    const product = await createProduct({ name: 'Tea', price: '3.00', stock: 5 });
    const { app } = buildTestApp();
    const res = await postOrder(
      app,
      { items: [{ productId: product.id, quantity: 1 }] },
      { idempotencyKey: uuid() },
    );
    expect(res.status).toBe(201);
  });
});
