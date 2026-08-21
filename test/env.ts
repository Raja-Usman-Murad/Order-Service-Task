/**
 * Runs first (jest setupFiles) so DB_NAME is orders_test before Sequelize is constructed.
 * dotenv will not override these once they are set.
 */
process.env.NODE_ENV = 'test';
process.env.DB_NAME = process.env.DB_TEST_NAME ?? 'orders_test';
process.env.QUEUE_DRIVER = 'memory';
process.env.DB_HOST = process.env.DB_HOST ?? '127.0.0.1';
process.env.DB_PORT = process.env.DB_PORT ?? '3307';
process.env.DB_USER = process.env.DB_USER ?? 'orders';
process.env.DB_PASSWORD = process.env.DB_PASSWORD ?? 'orders';
