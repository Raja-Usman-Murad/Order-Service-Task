/**
 * HTTP adapter for orders. Validates input, delegates to OrdersService,
 * and chooses 201 vs 200. No transactions, stock math, or locking here.
 */
import { Request, Response } from 'express';
import {
  createOrderBodySchema,
  idempotencyKeySchema,
  userIdSchema,
} from '../dto/create-order.dto';
import { ValidationError } from '../errors/app-errors';
import { DEFAULT_USER_ID, HttpHeader } from '../constants';
import { OrdersService } from './orders.service';

export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  create = async (req: Request, res: Response): Promise<void> => {
    const rawKey = req.header(HttpHeader.IDEMPOTENCY_KEY);
    const keyParsed = idempotencyKeySchema.safeParse(rawKey);
    if (!keyParsed.success) {
      const message = rawKey
        ? keyParsed.error.issues[0]?.message ?? 'Invalid Idempotency-Key'
        : 'Idempotency-Key header is required';
      throw new ValidationError(message);
    }

    const rawUserId = req.header(HttpHeader.USER_ID) ?? DEFAULT_USER_ID;
    const userParsed = userIdSchema.safeParse(rawUserId);
    if (!userParsed.success) {
      throw new ValidationError(userParsed.error.issues[0]?.message ?? 'Invalid X-User-Id');
    }

    const bodyParsed = createOrderBodySchema.safeParse(req.body);
    if (!bodyParsed.success) {
      throw new ValidationError(
        bodyParsed.error.issues[0]?.message ?? 'Invalid request body',
        bodyParsed.error.flatten(),
      );
    }

    const { order, created } = await this.ordersService.createOrder({
      userId: userParsed.data,
      items: bodyParsed.data.items,
      idempotencyKey: keyParsed.data,
    });

    res.status(created ? 201 : 200).json({ order });
  };
}
