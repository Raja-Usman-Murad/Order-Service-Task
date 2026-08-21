/**
 * Port for post-commit notifications. OrderService depends on this interface
 * only (dependency inversion) so swapping BullMQ vs in-memory never touches
 * business logic.
 */
import { NotificationTypeValue } from '../constants';

export interface NotificationJob {
  orderId: string;
  userId: string;
  type: NotificationTypeValue;
}

export interface NotificationQueue {
  enqueue(job: NotificationJob): Promise<void>;
}
