/**
 * Process entrypoint: connect to MySQL, then listen.
 */
import { createApp } from './app';
import { env } from './config/env';
import { sequelize } from './models';

async function main(): Promise<void> {
  await sequelize.authenticate();
  const { app } = createApp();
  app.listen(env.port, () => {
    console.log(`order-service listening on :${env.port} (queue=${env.queueDriver})`);
  });
}

main().catch((err) => {
  console.error('failed to start server', err);
  process.exit(1);
});
