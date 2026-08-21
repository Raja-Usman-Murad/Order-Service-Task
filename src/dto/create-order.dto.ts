/**
 * Request-shape validation at the controller boundary.
 * Runs before any service or DB call so malformed input never touches stock.
 */
import { z } from 'zod';

/**
 * Duplicate productIds are rejected (not merged). Merging would silently
 * inflate quantity if a buggy client sent the same id twice, which is
 * harder to debug than a 400 that names the duplicate.
 */
export const createOrderBodySchema = z
  .object({
    items: z
      .array(
        z.object({
          productId: z.string().min(1, 'productId must be a non-empty string'),
          quantity: z
            .number({ invalid_type_error: 'quantity must be an integer >= 1' })
            .int('quantity must be an integer >= 1')
            .min(1, 'quantity must be an integer >= 1'),
        }),
      )
      .min(1, 'items must be a non-empty array'),
  })
  .superRefine((body, ctx) => {
    const seen = new Set<string>();
    for (const item of body.items) {
      if (seen.has(item.productId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `duplicate productId in request: ${item.productId}`,
          path: ['items'],
        });
        return;
      }
      seen.add(item.productId);
    }
  });

export type CreateOrderBody = z.infer<typeof createOrderBodySchema>;

export const idempotencyKeySchema = z
  .string({ required_error: 'Idempotency-Key header is required' })
  .uuid('Idempotency-Key must be a UUID');

export const userIdSchema = z.string().min(1, 'X-User-Id must be a non-empty string');
