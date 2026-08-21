/**
 * Sequelize instance. One shared connection pool for the process.
 * Tests override DB_NAME so they never touch the development database.
 */
import { Sequelize } from 'sequelize';
import { env } from './env';

export const sequelize = new Sequelize(env.db.name, env.db.user, env.db.password, {
  host: env.db.host,
  port: env.db.port,
  dialect: 'mysql',
  logging: env.nodeEnv === 'development' ? console.log : false,
  // InnoDB is required for row-level locks (SELECT ... FOR UPDATE) and transactions.
  dialectOptions: {
    charset: 'utf8mb4',
  },
  pool: {
    max: 20,
    min: 0,
    acquire: 30_000,
    idle: 10_000,
  },
  define: {
    underscored: false,
    freezeTableName: true,
  },
});
