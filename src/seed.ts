/**
 * Seeds a small catalog for manual / frontend testing.
 * IDs are stable so README examples and the React app can hardcode them.
 */
import { Product, sequelize } from './models';

export const SEED_PRODUCTS = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Espresso Blend',
    price: '12.50',
    stock: 20,
    version: 0,
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Ceramic Mug',
    price: '18.00',
    stock: 8,
    version: 0,
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    name: 'Last Croissant',
    price: '4.25',
    stock: 1,
    version: 0,
  },
] as const;

async function seed(): Promise<void> {
  await sequelize.authenticate();
  await sequelize.sync();
  for (const product of SEED_PRODUCTS) {
    await Product.upsert(product);
  }
  console.log(`seeded ${SEED_PRODUCTS.length} products`);
  await sequelize.close();
}

if (require.main === module) {
  seed().catch((err) => {
    console.error('seed failed', err);
    process.exit(1);
  });
}
