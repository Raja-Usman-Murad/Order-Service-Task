/**
 * Composition root. The only place that reads QUEUE_DRIVER and constructs
 * a concrete NotificationQueue. OrderService depends on the interface —
 * this is dependency inversion: business logic never knows or cares which
 * driver is active.
 */
import { env } from './config/env';
import { QueueDriver } from './constants';
import { BullMqNotificationQueue } from './notification/bullmq-notification-queue';
import { InMemoryNotificationQueue } from './notification/in-memory-notification-queue';
import { NotificationQueue } from './notification/notification-queue.interface';
import { OrdersRepository } from './orders/orders.repository';
import { OrdersService } from './orders/orders.service';

export interface AppContainer {
  notificationQueue: NotificationQueue;
  ordersService: OrdersService;
}

export function createContainer(overrides?: {
  notificationQueue?: NotificationQueue;
}): AppContainer {
  const notificationQueue =
    overrides?.notificationQueue ?? createQueueFromEnv();
  const ordersService = new OrdersService(new OrdersRepository(), notificationQueue);
  return { notificationQueue, ordersService };
}

function createQueueFromEnv(): NotificationQueue {
  if (env.queueDriver === QueueDriver.BULLMQ) {
    return new BullMqNotificationQueue(env.redis);
  }
  return new InMemoryNotificationQueue();
}
