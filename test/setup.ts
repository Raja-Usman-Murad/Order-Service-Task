/**
 * Jest setup: wait for MySQL, recreate schema once per worker.
 * DB_NAME is already forced to orders_test by test/env.ts.
 */
import { Sequelize } from 'sequelize';
import { env } from '../src/config/env';
import { sequelize } from '../src/models';
import { testQueues } from './helpers';

async function ensureTestDatabase(): Promise<void> {
  const rootPassword = process.env.DB_ROOT_PASSWORD ?? 'root';
  const adminUser = process.env.DB_ROOT_USER ?? 'root';
  const admin = new Sequelize('mysql', adminUser, rootPassword, {
    host: env.db.host,
    port: env.db.port,
    dialect: 'mysql',
    logging: false,
  });
  await admin.query(`CREATE DATABASE IF NOT EXISTS \`${env.db.name}\``);
  await admin.query(
    `GRANT ALL PRIVILEGES ON \`${env.db.name}\`.* TO '${env.db.user}'@'%'`,
  );
  await admin.close();
}

async function waitForMysql(attempts = 40): Promise<void> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      await ensureTestDatabase();
      await sequelize.authenticate();
      return;
    } catch (err) {
      lastError = err;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw lastError;
}

beforeAll(async () => {
  await waitForMysql();
  await sequelize.sync({ force: true });
});

afterEach(async () => {
  await Promise.all(testQueues.splice(0).map((q) => q.drain()));
});

// Do not close the pool here — setupFilesAfterEnv runs per test file and
// closing would break subsequent files under --runInBand.
