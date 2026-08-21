/**
 * Zero-dependency queue: an array plus setImmediate worker.
 * Used in tests and when Redis is not available.
 *
 * Bonus: jobId === orderId plus a local `notified` set so a re-delivered
 * job (e.g. process restart mid-log) cannot double-notify.
 */
import { NotificationJob, NotificationQueue } from './notification-queue.interface';

const FAKE_SEND_DELAY_MS = 15;

export class InMemoryNotificationQueue implements NotificationQueue {
  /** Jobs accepted by enqueue — the service asserts against this after commit. */
  readonly enqueued: NotificationJob[] = [];
  readonly processed: NotificationJob[] = [];
  private readonly notified = new Set<string>();
  private readonly pending = new Set<Promise<void>>();

  async enqueue(job: NotificationJob): Promise<void> {
    this.enqueued.push(job);
    const work = new Promise<void>((resolve) => {
      setImmediate(() => {
        void this.process(job).finally(resolve);
      });
    });
    this.pending.add(work);
    void work.finally(() => this.pending.delete(work));
  }

  /** Wait for in-flight workers so Jest does not see leftover timers. */
  async drain(): Promise<void> {
    await Promise.all([...this.pending]);
  }

  private async process(job: NotificationJob): Promise<void> {
    // Deterministic idempotency key: the orderId itself. SETNX equivalent.
    if (this.notified.has(job.orderId)) {
      return;
    }
    this.notified.add(job.orderId);

    await new Promise((resolve) => setTimeout(resolve, FAKE_SEND_DELAY_MS));
    // Mocked delivery — no real email/SMS in this service.
    console.log(`notification sent for order ${job.orderId}`);
    this.processed.push(job);
  }
}
