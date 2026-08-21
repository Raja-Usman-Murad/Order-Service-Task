/**
 * BullMQ-backed queue. Selected only when QUEUE_DRIVER=bullmq and Redis is up.
 * Job id is the orderId so BullMQ itself rejects a second enqueue of the same order.
 */
import { Job, Queue, Worker } from 'bullmq';
import IORedis from 'ioredis';
import { NotificationJob, NotificationQueue } from './notification-queue.interface';

const QUEUE_NAME = 'order-notifications';
const FAKE_SEND_DELAY_MS = 25;

export class BullMqNotificationQueue implements NotificationQueue {
  private readonly connection: IORedis;
  private readonly queue: Queue<NotificationJob>;
  private readonly worker: Worker<NotificationJob>;
  private readonly notified = new Set<string>();

  constructor(redis: { host: string; port: number }) {
    this.connection = new IORedis({
      host: redis.host,
      port: redis.port,
      maxRetriesPerRequest: null,
    });

    this.queue = new Queue<NotificationJob>(QUEUE_NAME, {
      connection: this.connection,
      defaultJobOptions: {
        // Exponential backoff: 1s, 2s, 4s… across 5 attempts.
        attempts: 5,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: true,
        removeOnFail: false,
      },
    });

    this.worker = new Worker<NotificationJob>(
      QUEUE_NAME,
      async (job: Job<NotificationJob>) => {
        await this.send(job.data);
      },
      { connection: this.connection },
    );

    this.worker.on('failed', (job, err) => {
      console.error(
        `notification job failed for order ${job?.data.orderId}: ${err.message}`,
      );
    });
  }

  async enqueue(job: NotificationJob): Promise<void> {
    // jobId = orderId: a crash-and-retry of enqueue is a no-op if the job already exists.
    await this.queue.add(job.type, job, { jobId: job.orderId });
  }

  private async send(job: NotificationJob): Promise<void> {
    // Worker-side guard: SETNX-style. Survives BullMQ re-delivery after a crash
    // mid-processing (the job would be retried even with the same jobId).
    if (this.notified.has(job.orderId)) {
      return;
    }
    this.notified.add(job.orderId);

    await new Promise((resolve) => setTimeout(resolve, FAKE_SEND_DELAY_MS));
    console.log(`notification sent for order ${job.orderId}`);
  }

  async close(): Promise<void> {
    await this.worker.close();
    await this.queue.close();
    this.connection.disconnect();
  }
}
