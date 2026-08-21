/**
 * Persisted order. Total is always server-calculated; idempotencyKey is
 * uniquely indexed so retries cannot create a second row.
 */
import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';
import { OrderStatus, OrderStatusValue } from '../constants';

export interface OrderAttributes {
  id: string;
  userId: string;
  total: string;
  status: OrderStatusValue;
  idempotencyKey: string;
  createdAt?: Date;
  updatedAt?: Date;
}

type OrderCreation = Optional<OrderAttributes, 'id' | 'status'>;

export class Order
  extends Model<OrderAttributes, OrderCreation>
  implements OrderAttributes
{
  declare id: string;
  declare userId: string;
  declare total: string;
  declare status: OrderStatusValue;
  declare idempotencyKey: string;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Order.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    total: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM(
        OrderStatus.PENDING,
        OrderStatus.CONFIRMED,
        OrderStatus.FAILED,
      ),
      allowNull: false,
      defaultValue: OrderStatus.CONFIRMED,
    },
    idempotencyKey: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
    },
  },
  {
    sequelize,
    tableName: 'orders',
    modelName: 'Order',
    timestamps: true,
  },
);
