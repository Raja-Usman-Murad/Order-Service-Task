/**
 * Express application factory. Tests call createApp() with an injected queue
 * so they can assert enqueue without Redis.
 */
import cors from 'cors';
import express, { Express } from 'express';
import { AppContainer, createContainer } from './container';
import { asyncHandler } from './middleware/async-handler';
import { errorHandler } from './middleware/error-handler';
import { NotificationQueue } from './notification/notification-queue.interface';
import { OrdersController } from './orders/orders.controller';
import { ProductsController } from './products/products.controller';

export function createApp(overrides?: {
  notificationQueue?: NotificationQueue;
}): { app: Express; container: AppContainer } {
  const container = createContainer(overrides);
  const ordersController = new OrdersController(container.ordersService);
  const productsController = new ProductsController();

  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/products', asyncHandler(productsController.list));
  app.post('/orders', asyncHandler(ordersController.create));

  app.use(errorHandler);
  return { app, container };
}
