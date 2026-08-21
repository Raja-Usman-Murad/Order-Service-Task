/**
 * Line item for an order.
 *
 * Why we snapshot price onto OrderItem instead of joining live to Product.price:
 * product prices change over time (promotions, supplier cost). The customer was
 * charged the price that existed at purchase. Storing it here makes historical
 * order totals reproducible and audit-safe even after the catalog price moves.
 */
import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export interface OrderItemAttributes {
  id: string;
  orderId: string;
  productId: string;
  quantity: number;
  price: string;
  createdAt?: Date;
  updatedAt?: Date;
}

type OrderItemCreation = Optional<OrderItemAttributes, 'id'>;

export class OrderItem
  extends Model<OrderItemAttributes, OrderItemCreation>
  implements OrderItemAttributes
{
  declare id: string;
  declare orderId: string;
  declare productId: string;
  declare quantity: number;
  /** Copied from Product.price at purchase time — not a live foreign value. */
  declare price: string;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

OrderItem.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    orderId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'orders', key: 'id' },
      onDelete: 'CASCADE',
    },
    productId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'products', key: 'id' },
    },
    quantity: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 1 },
    },
    price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: 'order_items',
    modelName: 'OrderItem',
    timestamps: true,
  },
);
