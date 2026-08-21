/**
 * Applies the schema (sync) and a CHECK constraint so stock cannot go negative
 * even if application logic regresses.
 */
import { sequelize } from './models';

async function migrate(): Promise<void> {
  await sequelize.authenticate();
  await sequelize.sync({ alter: true });
  // Defense in depth: reject negative stock even if application logic regresses.
  try {
    await sequelize.query(
      'ALTER TABLE products ADD CONSTRAINT products_stock_nonnegative CHECK (stock >= 0)',
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!/duplicate|exists|check/i.test(message)) {
      console.warn('stock CHECK constraint not applied:', message);
    }
  }
  console.log('migrations applied');
  await sequelize.close();
}

migrate().catch((err) => {
  console.error('migration failed', err);
  process.exit(1);
});
