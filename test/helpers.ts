/**
 * Shared test fixtures: app factory, product seeder, order POST helper.
 */
import { Express } from 'express';
import request from 'supertest';
import { v4 as uuid } from 'uuid';
import { createApp } from '../src/app';
import { HttpHeader } from '../src/constants';
import { Product, sequelize } from '../src/models';
import { InMemoryNotificationQueue } from '../src/notification/in-memory-notification-queue';

export const USER_ID = 'user-test-1';

/** Queues created during a file — drained in afterEach so workers finish. */
export const testQueues: InMemoryNotificationQueue[] = [];

export async function resetSchema(): Promise<void> {
  await sequelize.sync({ force: true });
}

export async function createProduct(attrs: {
  id?: string;
  name: string;
  price: string;
  stock: number;
}): Promise<Product> {
  return Product.create({
    id: attrs.id ?? uuid(),
    name: attrs.name,
    price: attrs.price,
    stock: attrs.stock,
    version: 0,
  });
}

export function buildTestApp(): {
  app: Express;
  queue: InMemoryNotificationQueue;
} {
  const queue = new InMemoryNotificationQueue();
  testQueues.push(queue);
  const { app } = createApp({ notificationQueue: queue });
  return { app, queue };
}

export function postOrder(
  app: Express,
  body: object,
  headers?: { idempotencyKey?: string; userId?: string },
) {
  const req = request(app).post('/orders').send(body);
  const key = headers?.idempotencyKey ?? uuid();
  req.set(HttpHeader.IDEMPOTENCY_KEY, key);
  req.set(HttpHeader.USER_ID, headers?.userId ?? USER_ID);
  return req;
}
