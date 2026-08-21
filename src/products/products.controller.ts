/**
 * Read-only catalog endpoint used by the optional frontend and by tests.
 */
import { Request, Response } from 'express';
import { Product } from '../models/product.model';
import { toMoneyNumber } from '../utils/money';

export class ProductsController {
  list = async (_req: Request, res: Response): Promise<void> => {
    const products = await Product.findAll({ order: [['name', 'ASC']] });
    res.json({
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        price: toMoneyNumber(p.price),
        stock: p.stock,
      })),
    });
  };
}
