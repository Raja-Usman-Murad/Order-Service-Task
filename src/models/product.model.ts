/**
 * Product catalog row. Price and stock are authoritative here;
 * clients never supply a price, and stock must never go negative.
 */
import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';

export interface ProductAttributes {
  id: string;
  name: string;
  price: string;
  stock: number;
  version: number;
  createdAt?: Date;
  updatedAt?: Date;
}

type ProductCreation = Optional<ProductAttributes, 'id' | 'version'>;

export class Product
  extends Model<ProductAttributes, ProductCreation>
  implements ProductAttributes
{
  declare id: string;
  declare name: string;
  /** DECIMAL(10,2) — Sequelize returns decimals as strings to preserve precision. */
  declare price: string;
  declare stock: number;
  /**
   * Optimistic-locking token. Incremented on every stock mutation so Option B
   * (compare-and-swap) remains available even though we use Option A at runtime.
   */
  declare version: number;
  declare readonly createdAt: Date;
  declare readonly updatedAt: Date;
}

Product.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    price: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    stock: {
      type: DataTypes.INTEGER,
      allowNull: false,
      validate: { min: 0 },
    },
    version: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
  },
  {
    sequelize,
    tableName: 'products',
    modelName: 'Product',
    timestamps: true,
  },
);
