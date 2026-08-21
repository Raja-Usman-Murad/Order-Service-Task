/**
 * Registers associations and re-exports models so Sequelize can resolve includes.
 */
import { Order } from './order.model';
import { OrderItem } from './order-item.model';
import { Product } from './product.model';

Order.hasMany(OrderItem, { foreignKey: 'orderId', as: 'items' });
OrderItem.belongsTo(Order, { foreignKey: 'orderId' });
OrderItem.belongsTo(Product, { foreignKey: 'productId' });
Product.hasMany(OrderItem, { foreignKey: 'productId' });

export { Order, OrderItem, Product };
export { sequelize } from '../config/database';
